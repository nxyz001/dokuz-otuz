import { DealingRange, Dir, EngineEvent, Level, LevelType, Zone, ZoneType, TF_MS } from "./types";
import { Params } from "./params";
import { FullAnalysis } from "./analyze";
import { closeTs } from "./bars";
import { dealingRange, oteOf, rangePos, zoneState } from "./zones";
import { OpenRow, openStats } from "./openstats";
import { MIN, sessionTime, tradingDay } from "./time";

export const LEVEL_LABEL: Record<LevelType, string> = {
  PDH: "PDH", PDL: "PDL", PWH: "PWH", PWL: "PWL", ASIA_H: "Asya yüksek", ASIA_L: "Asya düşük", LON_H: "Londra yüksek", LON_L: "Londra düşük",
  ON_H: "Gece yüksek", ON_L: "Gece düşük", PM_H: "Pre-market yüksek", PM_L: "Pre-market düşük", R915_H: "09:15 aralığı üst", R915_L: "09:15 aralığı alt",
  MIDNIGHT: "Gece yarısı açılışı", OPEN_830: "08:30 açılışı", OPEN_930: "09:30 açılışı", EQH: "Eşit tepe", EQL: "Eşit dip", OLD_H: "Old High", OLD_L: "Old Low",
};
/** Listelerde ve sade grafikte kullanılan açık adlar. */
export const LEVEL_PLAIN: Record<LevelType, string> = {
  ...LEVEL_LABEL, PDH: "Önceki gün yüksek", PDL: "Önceki gün düşük", PWH: "Geçen hafta yüksek", PWL: "Geçen hafta düşük", R915_H: "9:15–9:30 yüksek", R915_L: "9:15–9:30 düşük", OLD_H: "Eski tepe", OLD_L: "Eski dip",
};
export const ZONE_LABEL: Record<ZoneType, string> = {
  fvg: "FVG", ifvg: "IFVG", bpr: "BPR", vi: "Volume Imbalance", ob: "Order Block", breaker: "Breaker", mitigation: "Mitigation",
  rejection: "Rejection", propulsion: "Propulsion", void: "Liquidity Void", ndog: "NDOG", nwog: "NWOG",
};
export const EVENT_LABEL: Record<EngineEvent["type"], string> = {
  sweep: "Süpürme", bos: "BOS", choch: "CHoCH", mss: "MSS", cisd: "CISD", displacement: "Displacement", smt: "SMT", judas: "Judas",
};
export const levelLabel = (t?: string) => (t && t in LEVEL_LABEL ? LEVEL_LABEL[t as LevelType] : t === "swing" ? "son swing" : t ?? "");

/** Kapanışı "at" anında bilinen son mumun indeksi; yoksa -1. */
export function lastIdx(a: FullAnalysis, at: number): number {
  let lo = 0, hi = a.bars.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (closeTs(a.bars[m], a.tf) <= at) lo = m + 1; else hi = m; }
  return lo - 1;
}
export const levelLive = (l: Level, at: number) => l.from <= at && l.to >= at && !(l.sweptTs && l.sweptTs <= at) && !(l.brokenTs && l.brokenTs <= at);

/** Bir olayı tek cümleyle anlatır; olay akışı ve uyarılar aynı metni kullanır. */
export function describeEvent(e: EngineEvent, f: (n: number) => string): string {
  const up = e.dir === "bull";
  switch (e.type) {
    case "sweep": return `${levelLabel(e.refLabel)} (${f(e.price)}) süpürüldü: ${e.meta?.ticks} tick aştı, ${e.meta?.minutes || "aynı"} dakikada döndü`;
    case "mss": return `${up ? "Yükseliş" : "Düşüş"} yönlü MSS, ${f(e.price)} kırıldı${e.meta?.displacement ? ", displacement ile" : ""}`;
    case "bos": return `${up ? "Yukarı" : "Aşağı"} BOS, ${f(e.price)}`;
    case "choch": return `${up ? "Yukarı" : "Aşağı"} CHoCH, ${f(e.price)}`;
    case "cisd": return `${up ? "Yükseliş" : "Düşüş"} yönlü CISD, ${f(e.price)}`;
    case "smt": return `${up ? "Yükseliş" : "Düşüş"} yönlü SMT: ${e.meta?.peer} ${levelLabel(e.refLabel)} seviyesini teyit etmedi`;
    default: return `${up ? "Yukarı" : "Aşağı"} displacement, ${f(e.price)}`;
  }
}

/* ---------- PD Array Matrix (Brief 6.3) ---------- */
/** Premium tarafında yukarıdan aşağıya öncelik; discount tarafı aynasıdır. */
const ORDER: (ZoneType | "old")[] = ["old", "rejection", "ob", "propulsion", "fvg", "ifvg", "bpr", "vi", "void", "ndog", "nwog", "breaker", "mitigation"];
export interface MatrixRow { key: string; label: string; tf: string; type: ZoneType | "old"; dir: Dir; top: number; bottom: number; dist: number; state: string; inside: boolean; rank: number; zone?: Zone }

/**
 * Dealing range içindeki aktif bölgeleri fiyatın üstü / altı olarak listeler. Fiyatın üstünde satış
 * tarafı (bear), altında alış tarafı (bull) PD array'ler yer alır.
 */
export function pdMatrix(zones: Zone[], levels: Level[], r: DealingRange, price: number, at: number, freshOnly = false) {
  const rows: MatrixRow[] = [];
  for (const z of zones) {
    if (z.ts > at || z.bottom > r.high || z.top < r.low) continue;
    const st = zoneState(z, at);
    if (st === "invalidated" || st === "filled" || (freshOnly && st !== "fresh")) continue;
    const inside = price >= z.bottom && price <= z.top;
    if (!inside && (z.dir === "bear") !== z.bottom > price) continue;
    rows.push({ key: z.id, label: ZONE_LABEL[z.type], tf: z.tf, type: z.type, dir: z.dir, top: z.top, bottom: z.bottom, state: st, inside, rank: ORDER.indexOf(z.type), dist: inside ? 0 : z.dir === "bear" ? z.bottom - price : price - z.top, zone: z });
  }
  for (const l of levels) {
    if (!/^OLD/.test(l.type) || !levelLive(l, at) || l.price > r.high || l.price < r.low) continue;
    const bear = l.side === "high";
    if (bear !== l.price > price) continue;
    rows.push({ key: l.id, label: LEVEL_LABEL[l.type], tf: "", type: "old", dir: bear ? "bear" : "bull", top: l.price, bottom: l.price, state: "fresh", inside: false, rank: 0, dist: Math.abs(l.price - price) });
  }
  return {
    above: rows.filter((x) => x.dir === "bear").sort((a, b) => b.bottom - a.bottom),
    below: rows.filter((x) => x.dir === "bull").sort((a, b) => b.top - a.top),
    pos: rangePos(r, price),
  };
}

/* ---------- Günün kontrol listesi (Brief 7) ---------- */
export interface Step { key: string; title: string; status: "ok" | "wait" | "no" | "na"; text: string }
export interface DayModel { day: string; steps: Step[]; range: DealingRange | null; row: OpenRow | null; price: number; bias: Dir | null }

export function dayModel(a: FullAnalysis, htf: FullAnalysis | null, at: number, p: Params, f: (n: number) => string): DayModel | null {
  const idx = lastIdx(a, at);
  if (idx < 0) return null;
  const price = a.bars[idx].c, day = tradingDay(a.bars[idx].t), cash = sessionTime(day, "09:30"), winEnd = cash + p.judas.windowMin * MIN;
  const range = dealingRange(a.bars, a.rangeSwings, a.days, idx, p);
  const live = a.levels.filter((l) => levelLive(l, at));
  const steps: Step[] = [];

  const h = htf?.events.filter((e) => (e.type === "bos" || e.type === "choch") && e.ts <= at).at(-1) ?? null;
  const bias = h?.dir ?? null;
  const major = live.filter((l) => /^(PD|PW)/.test(l.type));
  const dol = bias && major.filter((l) => (bias === "bull" ? l.side === "high" && l.price > price : l.side === "low" && l.price < price)).sort((x, y) => Math.abs(x.price - price) - Math.abs(y.price - price))[0];
  const pos = range ? rangePos(range, price) : null;
  steps.push({
    key: "bias", title: "Genel yön", status: bias ? "ok" : "wait",
    text: bias
      ? `1 saatlik yapı ${bias === "bull" ? "yukarı" : "aşağı"}. ${dol ? `O yöndeki en yakın alınmamış likidite ${levelLabel(dol.type)}, ${f(dol.price)}.` : "O yönde alınmamış PDH/PDL veya haftalık seviye yok."}${pos !== null ? ` Fiyat aralığın %${Math.round(pos * 100)} seviyesinde, ${pos > 0.5 ? "premium" : "discount"}.` : ""}`
      : "1 saatlik yapı için yeterli veri yok.",
  });

  const todays = a.levels.filter((l) => l.from <= at && l.to >= at && !/^(OLD|EQ)/.test(l.type));
  const eq = live.filter((l) => /^EQ/.test(l.type)).length;
  steps.push({ key: "levels", title: "Seviyeler hazır", status: todays.length ? "ok" : "wait", text: todays.length ? `${todays.length} referans seviye ve ${eq} eşit tepe/dip işaretli.` : "Seans seviyeleri henüz oluşmadı." });

  const row = at >= cash ? openStats(a.bars.slice(0, idx + 1), a.tf, p, [p.judas.ref]).filter((r) => r.day === day)[0] ?? null : null;
  const noRef = row && row.refHigh === null;
  steps.push({
    key: "judas", title: "9:30'da seviye alındı", status: row?.sweepTs ? "ok" : at < winEnd ? "wait" : "no",
    text: at < cash ? "Nakit açılış bekleniyor."
      : !row ? "Bu gün için 09:30 mumu yok."
      : noRef ? "Karşılaştırılacak seviyenin verisi eksik. Ayarlar, 9:30 kuralları bölümünden başka bir referans seçebilirsin."
      : row.sweepTs ? `İlk hareket ${row.firstDir === "UP" ? "yukarı" : "aşağı"}; ${f(row.sweptPrice!)} seviyesi ${f(row.sweepExcess!)} puan aşılıp geri dönüldü.`
      : row.firstDir ? `İlk hareket ${row.firstDir === "UP" ? "yukarı" : "aşağı"}, ${at < winEnd ? "henüz süpürme yok" : "pencerede süpürme olmadı"}.`
      : at < winEnd ? "İlk hareket eşiği henüz aşılmadı." : "Pencerede belirgin bir ilk hareket olmadı.",
  });

  const dir: Dir | null = row?.sweepTs ? (row.firstDir === "UP" ? "bear" : "bull") : null;
  const after = (t: EngineEvent["type"]) => (dir ? a.events.filter((e) => e.type === t && e.dir === dir && e.ts >= row!.sweepTs! && e.ts <= at && e.ts <= row!.sweepTs! + 2 * 60 * MIN)[0] : undefined);
  const mss = after("mss"), cisd = after("cisd");
  const smt = dir ? a.events.find((e) => e.type === "smt" && e.dir === dir && e.ts >= cash && e.ts <= at) : undefined;
  const conf = mss ?? cisd;
  steps.push({
    key: "confirm", title: "Dönüş teyidi", status: conf ? "ok" : !dir ? (at < winEnd ? "wait" : "no") : at < row!.sweepTs! + p.judas.confirmMin * MIN ? "wait" : "no",
    text: conf
      ? `${mss ? `MSS, ${f(mss.price)}${mss.meta?.displacement ? " (displacement ile)" : " (displacement yok)"}` : `CISD, ${f(cisd!.price)}`}. ${smt ? `SMT var (${smt.meta?.peer}).` : "SMT yok."}`
      : dir ? "Süpürmeden sonra MSS veya CISD görülmedi." : "Önce 9:30 süpürmesi gerekir.",
  });

  const zs = conf && dir ? a.zones.filter((z) => (z.type === "fvg" || z.type === "ob") && z.dir === dir && z.ts >= row!.sweepTs! && z.ts <= conf.ts + 2 * TF_MS[a.tf] && z.ts <= at) : [];
  const zone = zs.filter((z) => z.type === "fvg").at(-1) ?? zs.at(-1);
  let ztext = conf ? "MSS bir FVG ya da Order Block bırakmadı." : "Teyit bekleniyor.";
  if (zone && range) {
    const ok = dir === "bull" ? zone.mid < (range.high + range.low) / 2 : zone.mid > (range.high + range.low) / 2;
    const o = oteOf(range), inOte = zone.top >= Math.min(o.a, o.b) && zone.bottom <= Math.max(o.a, o.b);
    ztext = `${ZONE_LABEL[zone.type]} ${f(zone.bottom)} – ${f(zone.top)}, ${ok ? "aralığın doğru tarafında" : "aralığın ters tarafında"}${inOte ? ", OTE ile kesişiyor" : ""}.`;
  }
  steps.push({ key: "zone", title: "İlgi bölgesi", status: zone ? "ok" : conf ? "no" : steps[3].status === "no" ? "no" : "wait", text: ztext });

  const tgt = dir ? live.filter((l) => l.side !== "open" && (dir === "bull" ? l.side === "high" && l.price > price : l.side === "low" && l.price < price) && !/^(OLD|EQ)/.test(l.type)).sort((x, y) => Math.abs(x.price - price) - Math.abs(y.price - price))[0] : undefined;
  steps.push({
    key: "target", title: "Karşı hedef", status: tgt ? "ok" : steps[4].status === "no" ? "no" : "wait",
    text: tgt ? `${levelLabel(tgt.type)}, ${f(tgt.price)} (${f(Math.abs(tgt.price - price))} puan uzakta).` : dir ? "Karşı tarafta alınmamış referans kalmadı." : "Dönüş yönü belli olunca gösterilir.",
  });
  // Referansın verisi yoksa kural hiç uygulanamamıştır; bu "olmadı" demek değildir.
  if (noRef) for (const x of steps.slice(2)) { x.status = "na"; if (x.key !== "judas") x.text = "Önceki adım hesaplanamadığı için bu da hesaplanamadı."; }
  return { day, steps, range, row, price, bias };
}
