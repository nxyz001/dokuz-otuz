import { Bar, Dir, EngineEvent, Level, Swing, TF } from "./types";
import { Params } from "./params";
import { closeTs, lowerBound } from "./bars";

const broke = (b: Bar, price: number, up: boolean, type: "close" | "wick") =>
  up ? (type === "close" ? b.c : b.h) > price : (type === "close" ? b.c : b.l) < price;

/**
 * KURAL (Brief 5.2): BOS = trend yönünde son teyitli swing'in kırılması; CHoCH = trende karşı ilk kırılım.
 * Kırılım varsayılan olarak kapanışla, istenirse fitille ölçülür.
 */
export function findStructure(bars: Bar[], swings: Swing[], disp: Int8Array, tf: TF, p: Params): EngineEvent[] {
  const out: EngineEvent[] = [];
  const byConfirm = [...swings].sort((a, b) => a.confirmIdx - b.confirmIdx);
  let hi: Swing | null = null, lo: Swing | null = null, trend: Dir | null = null, k = 0;
  for (let i = 0; i < bars.length; i++) {
    for (const up of [true, false]) {
      const s: Swing | null = up ? hi : lo;
      if (!s || !broke(bars[i], s.price, up, p.breakType)) continue;
      const dir: Dir = up ? "bull" : "bear";
      out.push({
        id: `st-${dir}-${bars[i].t}`, type: trend && trend !== dir ? "choch" : "bos", dir, ts: closeTs(bars[i], tf), i, t: bars[i].t,
        price: s.price, refT: s.t, refPrice: s.price, meta: { displacement: disp[i] === (up ? 1 : -1) },
      });
      trend = dir;
      if (up) hi = null; else lo = null;
    }
    while (k < byConfirm.length && byConfirm[k].confirmIdx <= i) { const s = byConfirm[k++]; if (s.kind === "high") hi = s; else lo = s; }
  }
  return out;
}

export interface MssHit { idx: number; confirm: number; swing: Swing; displacement: boolean; fvg: boolean }
/**
 * KURAL (Brief 5.2): MSS = likidite süpürmesinden sonra en çok K mum içinde, süpürmeden ÖNCEKİ son teyitli
 * ters swing'in kırılması. İsteğe bağlı şartlar: kıran mum displacement olsun, kırılım FVG bıraksın.
 * Fiyat süpürme ucunun ötesinde kapanırsa kurulum iptal olur.
 */
export function mssAfterSweep(
  bars: Bar[], swings: Swing[], disp: Int8Array, sweepIdx: number, extreme: number, dir: Dir, maxBars: number,
  p: Pick<Params, "breakType" | "mssNeedDisplacement" | "mssNeedFvg">,
): MssHit | null {
  const up = dir === "bull", kind = up ? "high" : "low", sg = up ? 1 : -1;
  // sweepIdx anında teyitli son ters swing (teyit gecikmesi uygulanır)
  let a = 0, b = swings.length;
  while (a < b) { const m = (a + b) >> 1; if (swings[m].i <= sweepIdx) a = m + 1; else b = m; }
  let sw: Swing | null = null;
  for (let k = a - 1; k >= 0 && k > a - 400; k--)
    if (swings[k].kind === kind && swings[k].confirmIdx <= sweepIdx) { sw = swings[k]; break; }
  if (!sw || broke(bars[sweepIdx], sw.price, up, p.breakType)) return null;
  const gapAt = (j: number) => j >= 2 && j < bars.length && (up ? bars[j - 2].h < bars[j].l : bars[j - 2].l > bars[j].h);
  for (let j = sweepIdx + 1; j < bars.length && j <= sweepIdx + maxBars; j++) {
    if (up ? bars[j].c < extreme : bars[j].c > extreme) return null;
    if (!broke(bars[j], sw.price, up, p.breakType)) continue;
    const displacement = disp[j] === sg;
    if (p.mssNeedDisplacement && !displacement) continue;
    let fvg = false;
    for (let m = sweepIdx + 1; m <= j && !fvg; m++) fvg = gapAt(m);
    let confirm = j;
    if (p.mssNeedFvg && !fvg) {
      if (!gapAt(j + 1)) continue;
      fvg = true; confirm = j + 1;
    }
    return { idx: j, confirm, swing: sw, displacement, fvg };
  }
  return null;
}

const rank = (label = "") => (/^OLD/.test(label) ? 0 : /^EQ/.test(label) ? 1 : 2);

/** Tüm süpürmeler için MSS arar. Aynı mumda çakışanlarda referans seviyesi en önemli olan süpürme tutulur. */
export function findMss(bars: Bar[], swings: Swing[], sweeps: EngineEvent[], disp: Int8Array, tf: TF, p: Params): EngineEvent[] {
  const m = new Map<string, EngineEvent>();
  for (const s of sweeps) {
    const r = mssAfterSweep(bars, swings, disp, s.i, s.meta!.extreme!, s.dir, p.mssLookback, p);
    if (!r) continue;
    const key = `mss-${s.dir}-${bars[r.idx].t}`, old = m.get(key);
    if (old && rank(old.refLabel) > rank(s.refLabel)) continue;
    m.set(key, {
      id: key, type: "mss", dir: s.dir, ts: closeTs(bars[r.confirm], tf), i: r.confirm, t: bars[r.idx].t,
      price: r.swing.price, refT: r.swing.t, refPrice: r.swing.price, refLabel: s.refLabel, refId: s.refId,
      meta: { displacement: r.displacement, fvg: r.fvg, sweepId: s.id, extreme: s.meta!.extreme, extremeT: s.meta!.extremeT, turtle: s.meta!.turtle },
    });
  }
  return [...m.values()].sort((a, b) => a.ts - b.ts);
}

/**
 * KURAL (Brief 5.4): CISD (bull) = son ardışık düşüş mumları serisinin İLK mumunun açılışının üstünde kapanış;
 * bear tersi. Varsayılan olarak yalnızca aynı yönlü bir süpürmeden sonra ve süpürme başına bir kez aranır.
 */
export function findCisd(bars: Bar[], sweeps: EngineEvent[], tf: TF, p: Params): EngineEvent[] {
  const out: EngineEvent[] = [];
  const run = { bull: null as null | { open: number; t: number }, bear: null as null | { open: number; t: number } };
  const lastSweep: Record<Dir, EngineEvent | null> = { bull: null, bear: null };
  let last = 0, k = 0;
  for (let i = 0; i < bars.length; i++) {
    while (k < sweeps.length && sweeps[k].i <= i) { lastSweep[sweeps[k].dir] = sweeps[k]; k++; }
    const b = bars[i], s = Math.sign(b.c - b.o);
    if (s !== 0 && s !== last) {
      if (s < 0) run.bull = { open: b.o, t: b.t }; else run.bear = { open: b.o, t: b.t };
      last = s;
    }
    for (const dir of ["bull", "bear"] as const) {
      const r = run[dir];
      if (!r || (dir === "bull" ? !(s > 0 && b.c > r.open) : !(s < 0 && b.c < r.open))) continue;
      run[dir] = null;
      const sw = lastSweep[dir];
      if (p.cisdNeedSweep && (!sw || i - sw.i > p.mssLookback)) continue;
      if (p.cisdNeedSweep) lastSweep[dir] = null;
      out.push({
        id: `cisd-${dir}-${b.t}`, type: "cisd", dir, ts: closeTs(b, tf), i, t: b.t, price: r.open, refT: r.t, refPrice: r.open,
        meta: { sweepId: sw?.id },
      });
    }
  }
  return out;
}

/**
 * KURAL (Brief 5.5): SMT = korele endeksler aynı aralıkta aynı referansı birlikte kırmıyor.
 * 1) Swing: NQ'nun ardışık iki swing'i ile peer'ın aynı mumlardaki uçları ters yönde.
 * 2) Seans seviyesi: NQ seviyeyi süpürdü, peer o ana kadar kendi aynı seviyesini aşmadı.
 * Peer verisi aynı zaman damgalarında yoksa olay üretilmez.
 */
export function findSmt(
  bars: Bar[], swings: Swing[], sweeps: EngineEvent[], levels: Level[],
  peer: { name: string; bars: Bar[]; levels: Level[] }, tf: TF, p: Params,
): EngineEvent[] {
  const out: EngineEvent[] = [], pb = peer.bars, n = p.smtSwingN;
  const extreme = (i: number, hi: boolean): number | null => {
    const a = bars[Math.max(0, i - n)].t, b = bars[Math.min(bars.length - 1, i + n)].t;
    let c = 0, e = hi ? -Infinity : Infinity;
    for (let j = lowerBound(pb, a); j < pb.length && pb[j].t <= b; j++, c++) e = hi ? Math.max(e, pb[j].h) : Math.min(e, pb[j].l);
    return c >= 2 * n ? e : null;
  };
  for (const kind of ["high", "low"] as const) {
    const s = swings.filter((x) => x.kind === kind), hi = kind === "high";
    for (let k = 1; k < s.length; k++) {
      const a = s[k - 1], b = s[k];
      if (b.i - a.i > p.smtMaxBars) continue;
      const pa = extreme(a.i, hi), pc = extreme(b.i, hi);
      if (pa === null || pc === null) continue;
      if ((b.price - a.price) * (pc - pa) >= 0) continue;
      out.push({
        id: `smt-${kind}-${b.t}`, type: "smt", dir: hi ? "bear" : "bull", ts: b.ts, i: b.confirmIdx, t: b.t, price: b.price,
        refT: a.t, refPrice: a.price, refLabel: "swing", meta: { peer: peer.name },
      });
    }
  }
  const peerLv = new Map(peer.levels.map((l) => [l.id, l]));
  const own = new Map(levels.map((l) => [l.id, l]));
  for (const sw of sweeps) {
    const lv = own.get(sw.refId!), pl = peerLv.get(sw.refId!);
    if (!lv || !pl || /^(OLD|EQ)/.test(lv.type)) continue;
    const a = lowerBound(pb, pl.from), b = lowerBound(pb, sw.t + 1);
    if (b - a < 1) continue;
    let held = true;
    for (let j = a; j < b && held; j++) held = lv.side === "high" ? pb[j].h <= pl.price : pb[j].l >= pl.price;
    if (!held) continue;
    sw.meta!.smt = true;
    out.push({
      id: `smt-lv-${sw.id}`, type: "smt", dir: sw.dir, ts: sw.ts, i: sw.i, t: sw.t, price: sw.price, refT: sw.refT, refPrice: sw.refPrice,
      refLabel: lv.type, refId: sw.refId, meta: { peer: peer.name },
    });
  }
  return out.sort((a, b) => a.ts - b.ts);
}

/** Zone modülünün kullandığı küçük yardımcı: [a, b] arası en düşük/en yüksek. */
export function minMax(bars: Bar[], a: number, b: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (let i = Math.max(0, a); i <= b && i < bars.length; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
  return [lo, hi];
}
