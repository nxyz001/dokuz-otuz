import "server-only";
import { after } from "next/server";
import { and, asc, count, desc, eq, gte, lt, max, min, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { candles, journal, openStats as osTable, settingsTable, userMarks } from "@/db/schema";
import { headers } from "next/headers";
import { visitorId } from "./visitor";
import { Bar, TF, TF_MS } from "@/engine/types";
import { closeTs, resample } from "@/engine/bars";
import { DAY, HOUR, MIN, tradingDay } from "@/engine/time";
import { openStats, OpenRow } from "@/engine/openstats";
import { analyze, FullAnalysis } from "@/engine/analyze";
import { paramsHash } from "@/engine/params";
import { AnyInst, DEFAULT_SETTINGS, Settings, SOURCE_LABEL, Source, TICK, settingsSchema } from "@/lib/settings";
import { PROVIDERS, Y_LIMIT, yahoo } from "./providers";
import { sampleBars } from "./sample";

/* ---------- Ayarlar ---------- */
/** Ayarlar, işaretler ve günlük ziyaretçiye özeldir. Mum verileri herkesin ortak kullandığı fiyatlardır. */
const KEY = (v: string) => `app:${v}`;
const bucket = async (s: Source): Promise<string> => (s === "csv" ? `csv:${await visitorId()}` : s); // CSV ile yüklenen veri yükleyene özeldir

/** Ziyaretçi numarasından önceki kurulumdan kalan tek kişilik kayıtlar, ilk açan ziyaretçiye geçer (süreç başına bir kez). */
async function claimLegacy(v: string) {
  if (g.__legacyDone) return;
  // Yalnızca tarayıcıda sayfa açılışı sayılır: sağlık kontrolü, bot ya da API isteği eski kayıtları kapamasın
  if ((await headers()).get("sec-fetch-dest") !== "document") return;
  g.__legacyDone = true;
  try {
    const d = await db(), old = await d.select().from(settingsTable).where(eq(settingsTable.key, "app"));
    if (old[0]) { await d.insert(settingsTable).values({ key: KEY(v), valueJson: old[0].valueJson }).onConflictDoNothing(); await d.delete(settingsTable).where(eq(settingsTable.key, "app")); }
    await d.update(userMarks).set({ visitorId: v }).where(eq(userMarks.visitorId, ""));
    await d.update(journal).set({ visitorId: v }).where(eq(journal.visitorId, ""));
    await d.update(candles).set({ source: `csv:${v}` }).where(eq(candles.source, "csv"));
    await d.delete(osTable).where(eq(osTable.source, "csv"));
  } catch (e) { g.__legacyDone = false; console.error("Eski kayıtlar devredilemedi", e); }
}
export async function getSettings(): Promise<Settings> {
  try {
    const v = await visitorId(), d = await db();
    let r = await d.select().from(settingsTable).where(eq(settingsTable.key, KEY(v)));
    if (!r[0]) { await claimLegacy(v); r = await d.select().from(settingsTable).where(eq(settingsTable.key, KEY(v))); }
    const p = r[0] && settingsSchema.safeParse(JSON.parse(r[0].valueJson));
    return p && p.success ? p.data : DEFAULT_SETTINGS;
  } catch (e) { console.error("Ayarlar okunamadı", e); return DEFAULT_SETTINGS; }
}
export async function saveSettings(s: Settings) {
  const v = JSON.stringify(s);
  const key = KEY(await visitorId());
  await (await db()).insert(settingsTable).values({ key, valueJson: v }).onConflictDoUpdate({ target: settingsTable.key, set: { valueJson: v } });
}

/* ---------- Mum deposu ---------- */
export async function storeBars(inst: AnyInst, source: Source, tf: TF, bars: Bar[]) {
  const d = await db(), src = await bucket(source);
  for (let i = 0; i < bars.length; i += 1000) {
    await d.insert(candles).values(bars.slice(i, i + 1000).map((b) => ({ instrumentId: inst, source: src, tf, ts: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })))
      .onConflictDoUpdate({
        target: [candles.instrumentId, candles.source, candles.tf, candles.ts],
        set: { o: sql`excluded.open`, h: sql`excluded.high`, l: sql`excluded.low`, c: sql`excluded.close`, v: sql`excluded.volume` },
      });
  }
}
async function readTf(inst: AnyInst, source: Source, tf: TF, from: number, to: number): Promise<Bar[]> {
  const w = and(eq(candles.instrumentId, inst), eq(candles.source, await bucket(source)), eq(candles.tf, tf), gte(candles.ts, from), lt(candles.ts, to));
  return (await db()).select({ t: candles.ts, o: candles.o, h: candles.h, l: candles.l, c: candles.c, v: candles.v }).from(candles).where(w).orderBy(asc(candles.ts));
}
export async function extent(inst: AnyInst, source: Source, tf: TF) {
  const r = await (await db()).select({ a: min(candles.ts), b: max(candles.ts), n: count() }).from(candles)
    .where(and(eq(candles.instrumentId, inst), eq(candles.source, await bucket(source)), eq(candles.tf, tf)));
  return { from: r[0].a, to: r[0].b, n: r[0].n };
}
/** Yalnızca son mumun zamanı. Dizinden tek satır okur; uzak veritabanında her dakika bütün mumları saymamak için. */
export async function lastTs(inst: AnyInst, source: Source, tf: TF): Promise<number | null> {
  const r = await (await db()).select({ t: candles.ts }).from(candles).where(and(eq(candles.instrumentId, inst), eq(candles.source, await bucket(source)), eq(candles.tf, tf))).orderBy(desc(candles.ts)).limit(1);
  return r[0]?.t ?? null;
}
export async function allExtents() {
  const me = `csv:${await visitorId()}`;
  const rows = await (await db()).select({ inst: candles.instrumentId, source: candles.source, tf: candles.tf, from: min(candles.ts), to: max(candles.ts), n: count() })
    .from(candles).groupBy(candles.instrumentId, candles.source, candles.tf);
  // Başkalarının CSV verisi görünmez; kendininki "csv" adıyla görünür
  return rows.filter((r) => !r.source.startsWith("csv:") || r.source === me).map((r) => (r.source === me ? { ...r, source: "csv" } : r));
}

/** Aynı anda iki kaynaktan gelen mumlarda hazır (native) mum önceliklidir. */
function merge(pref: Bar[], other: Bar[]): Bar[] {
  if (!pref.length) return other;
  if (!other.length) return pref;
  const m = new Map(other.map((b) => [b.t, b]));
  for (const b of pref) m.set(b.t, b);
  return [...m.values()].sort((a, b) => a.t - b.t);
}

/** İstenen zaman dilimini verir: hazır mumlar + 1m'den üretilenler. Kapanmamış son mum düşürülür. */
export async function loadBars(inst: AnyInst, source: Source, tf: TF, from: number, to: number): Promise<Bar[]> {
  const day0 = from - 2 * DAY; // grup sınırında yarım mum kalmasın
  let out: Bar[], end: number;
  if (source === "sample") {
    const all = sampleBars(inst, Math.min(to, Date.now()));
    const base = all.filter((b) => b.t >= day0);
    end = base.length ? base[base.length - 1].t + MIN : 0;
    out = tf === "1m" ? base : resample(base, tf);
  } else {
    const m1 = await readTf(inst, source, "1m", day0, to);
    end = m1.length ? m1[m1.length - 1].t + MIN : 0;
    if (tf === "1m") out = m1;
    else {
      const lvl = async (x: TF) => merge(await readTf(inst, source, x, day0, to), resample(m1, x));
      if (tf === "5m") out = await lvl("5m");
      else {
        const m15 = await lvl("15m");
        out = tf === "15m" ? m15 : merge(await readTf(inst, source, "1h", day0, to), resample(m15, "1h"));
        if (TF_MS[tf] > HOUR) out = merge(await readTf(inst, source, tf, day0, to), resample(out, tf));
      }
      if (!end && out.length) end = closeTs(out[out.length - 1], tf);
    }
  }
  if (out.length && Date.now() - end < 30 * MIN && closeTs(out[out.length - 1], tf) > end) out = out.slice(0, -1);
  return out.filter((b) => b.t >= from && b.t < to);
}

/* ---------- Yahoo tazeleme ---------- */
interface RState { at: number; htfAt: number; error?: string; job?: Promise<void>; htf?: Promise<void> }
const g = globalThis as unknown as { __refresh?: Map<string, RState>; __mem?: Map<string, unknown>; __legacyDone?: boolean };
const states = (g.__refresh ??= new Map());

async function pull(inst: AnyInst, tf: TF) {
  const last = await lastTs(inst, "yahoo", tf), now = Date.now(), [back] = Y_LIMIT[tf]!;
  const overlap = tf === "1m" ? 3 * HOUR : 2 * DAY;
  await storeBars(inst, "yahoo", tf, await yahoo.fetchCandles(inst, tf, last ? last - overlap : now - back * DAY, now));
}
/** Yahoo'dan yeni mumları çeker ve biriktirir. En fazla 45 saniyede bir istek; hata uygulamayı durdurmaz. */
export async function refresh(inst: AnyInst): Promise<string | undefined> {
  let s = states.get(inst);
  if (!s) states.set(inst, (s = { at: 0, htfAt: 0 }));
  const st = s;
  if (st.job) { await st.job; if (st.htfAt === 0) await st.htf; return st.error; }
  if (Date.now() - st.at < 45_000) return st.error;
  st.job = (async () => {
    try { await pull(inst, "1m"); st.error = undefined; }
    catch (e) { st.error = e instanceof Error ? (e.message === "fetch failed" ? "bağlantı kurulamadı" : e.message) : String(e); console.warn("Yahoo tazeleme:", inst, st.error); }
    st.at = Date.now(); st.job = undefined;
  })();
  if (Date.now() - st.htfAt > HOUR && !st.htf)
    st.htf = Promise.all((["5m", "15m", "1h"] as TF[]).map((t) => pull(inst, t))).then(() => { st.htfAt = Date.now(); }, (e) => console.warn("Yahoo HTF:", inst, String(e)))
      .finally(() => { st.htf = undefined; });
  // İlk kurulumda üst zaman dilimleri de beklenir; sonraki tazelemelerde arka planda kalır.
  if (st.htfAt === 0) await Promise.all([st.job, st.htf]);
  else {
    // Vercel yanıt gidince işlevi dondurabilir; after arka plandaki indirmenin bitmesini sağlar
    if (st.htf) { const h = st.htf; after(() => h); }
    await st.job;
  }
  return st.error;
}

export interface Resolved { source: Source; wanted: Source; note: string | null; label: string }
/** Ayardaki kaynağı çözer; veri yoksa örnek veriye düşer ve nedenini söyler. */
export async function resolveSource(inst: "NQ" | "NAS100", s: Settings, doRefresh = true): Promise<Resolved> {
  const wanted = s.source[inst];
  let err: string | undefined, source: Source = wanted, note: string | null = null;
  if (wanted === "yahoo" && doRefresh) err = await refresh(inst);
  if (wanted !== "sample") {
    const empty = async () => (await Promise.all([lastTs(inst, wanted, "1m"), lastTs(inst, wanted, "5m")])).every((x) => x === null);
    let none = await empty();
    // Boş veritabanında ilk açılan sayfa geçmiş bir gün olabilir: örnek veriye düşmeden önce indirmeyi dene
    if (none && wanted === "yahoo" && !doRefresh) { err = await refresh(inst); none = await empty(); }
    if (none) {
      source = "sample";
      note = wanted === "yahoo" ? `Yahoo Finance'e ulaşılamadı${err ? ` (${err})` : ""}. Örnek veri gösteriliyor.`
        : `${SOURCE_LABEL[wanted]} kaynağında ${inst} verisi yok. Örnek veri gösteriliyor; Ayarlar'dan veri ekleyebilirsin.`;
    } else if (err) note = `Yahoo Finance yanıt vermedi (${err}). Kayıtlı son veri gösteriliyor.`;
  }
  const label = source === "yahoo" && inst === "NAS100" ? "Yahoo ^NDX, CFD yerine endeks verisi" : source === "sample" ? "Sentetik örnek veri" : SOURCE_LABEL[source];
  return { source, wanted, note, label };
}

/** Sağlayıcıdan elle indirme (Databento / OANDA). */
export async function fetchFrom(id: "databento" | "oanda", inst: AnyInst, from: number, to: number) {
  const p = PROVIDERS[id];
  if (!p.available()) throw new Error(`${SOURCE_LABEL[id]} anahtarı .env içinde yok.`);
  const bars = await p.fetchCandles(inst, "1m", from, to);
  await storeBars(inst, id, "1m", bars);
  return bars.length;
}

/* ---------- Hesap önbelleği ---------- */
const mem = (g.__mem ??= new Map());
async function memo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (mem.has(key)) { const v = mem.get(key) as Promise<T>; mem.delete(key); mem.set(key, v); return v; }
  const v = fn(); mem.set(key, v); v.catch(() => mem.delete(key));
  if (mem.size > 12) mem.delete(mem.keys().next().value!);
  return v;
}
async function signature(inst: AnyInst, source: Source, tf: TF) {
  if (source === "sample") return "s" + Math.floor(Date.now() / (30 * MIN));
  const [a, b] = await Promise.all([extent(inst, source, "1m"), extent(inst, source, tf)]);
  // Son saatin içindeki yeni mumlar geçmiş istatistiği değiştirmez; imza saatte bir döner.
  return [a.from, Math.floor((a.to ?? 0) / HOUR), Math.floor(a.n / 60), b.from, Math.floor((b.to ?? 0) / HOUR)].join("-");
}

/** open_stats satırları. Veri imzası ve params_hash aynıysa tablodan okunur, değilse yeniden hesaplanır. */
export async function getOpenStats(inst: AnyInst, source: Source, tf: "1m" | "5m", s: Settings): Promise<OpenRow[]> {
  const hash = paramsHash(s.params), sig = await signature(inst, source, tf), sb = await bucket(source);
  return memo(`os|${inst}|${sb}|${tf}|${hash}|${sig}`, async () => {
    const calc = async () => openStats(await loadBars(inst, source, tf, 0, Date.now()), tf, s.params)
      // Yarım günlerde (13:00 kapanış) 16:00 mumu hiç gelmez; geçmiş gün yine de tamamlanmıştır.
      .filter((r) => r.complete || r.day < tradingDay(Date.now()));
    if (source === "sample") return calc();
    const d = await db(), w = and(eq(osTable.instrumentId, inst), eq(osTable.source, sb), eq(osTable.tf, tf));
    const old = await d.select({ h: osTable.paramsHash, s: osTable.dataSig, j: osTable.rowJson }).from(osTable).where(w).orderBy(asc(osTable.dayNy));
    if (old.length && old.every((r) => r.h === hash && r.s === sig)) return old.map((r) => JSON.parse(r.j) as OpenRow);
    const rows = await calc();
    await d.transaction(async (tx) => {
      await tx.delete(osTable).where(w);
      for (let i = 0; i < rows.length; i += 500)
        await tx.insert(osTable).values(rows.slice(i, i + 500).map((r) => ({
          instrumentId: inst, source: sb, tf, dayNy: r.day, ref: r.ref, weekday: r.weekday, firstMoveDir: r.firstDir, firstMoveTime: r.firstTs, sweptRef: r.sweptPrice,
          reversal: r.reversal, reversalTime: r.reversalTs, mfePts: r.mfe, maePts: r.mae, paramsHash: hash, dataSig: sig, rowJson: JSON.stringify(r),
        })));
    });
    return rows;
  });
}

/** Son N takvim gününün tam analizi (tarayıcı ve bölge istatistikleri için). */
export async function getAnalysis(inst: "NQ" | "NAS100", source: Source, tf: TF, days: number, s: Settings): Promise<FullAnalysis> {
  const sig = await signature(inst, source, tf), key = `an|${inst}|${await bucket(source)}|${tf}|${days}|${paramsHash(s.params)}|${sig}`;
  return memo(key, async () => {
    const from = Date.now() - days * DAY, to = Date.now(), peer = s.params.smtPeer;
    if (source === "yahoo") await refresh(peer);
    const [bars, pb] = await Promise.all([loadBars(inst, source, tf, from, to), loadBars(peer, source, tf, from, to)]);
    return analyze(bars, tf, TICK[inst], s.params, { name: peer, bars: pb });
  });
}
