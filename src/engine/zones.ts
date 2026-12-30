import { Bar, DealingRange, Dir, EngineEvent, Swing, TF, TF_MS, Zone, ZoneState } from "./types";
import { Params } from "./params";
import { closeTs, lowerBound } from "./bars";
import { DayCtx } from "./levels";
import { minMax } from "./structure";
import { weekday, isHoliday, addDays, sessionTime, MIN } from "./time";

type Seed = Pick<Zone, "type" | "dir" | "top" | "bottom" | "t" | "confirmIdx"> & { mid?: number; srcId?: string };

/**
 * Bölge yaşam döngüsü (Brief 6.2): oluştu -> dokunuldu -> orta noktaya (CE / Mean Threshold) ulaştı ->
 * tamamen doldu; öbür tarafta KAPANIŞ olursa geçersiz. Takip, teyit mumundan SONRAKİ mumla başlar.
 */
export function trackZone(bars: Bar[], tf: TF, s: Seed, maxBars: number, canInvalidate = true): Zone & { invalidIdx?: number; tapIdx?: number } {
  const z: Zone & { invalidIdx?: number; tapIdx?: number } = {
    ...s, tf, mid: s.mid ?? (s.top + s.bottom) / 2, ts: closeTs(bars[s.confirmIdx], tf),
    // Tek mum birden çok bölgeyi bozabilir; türeyen bölgenin kimliği kaynağını da taşır.
    id: `${tf}-${s.type}-${s.dir}-${s.t}-${s.confirmIdx > 0 ? bars[s.confirmIdx].t : 0}${s.srcId ? `<${s.srcId}` : ""}`,
  };
  const up = s.dir === "bull", end = Math.min(bars.length, s.confirmIdx + 1 + maxBars);
  for (let i = s.confirmIdx + 1; i < end; i++) {
    const b = bars[i];
    if (up ? b.l > z.top : b.h < z.bottom) continue;
    const ts = closeTs(b, tf);
    if (!z.tappedTs) { z.tappedTs = ts; z.tapIdx = i; }
    if (!z.midTs && (up ? b.l <= z.mid : b.h >= z.mid)) z.midTs = ts;
    if (!z.filledTs && (up ? b.l <= z.bottom : b.h >= z.top)) z.filledTs = ts;
    if (canInvalidate && (up ? b.c < z.bottom : b.c > z.top)) { z.invalidatedTs = ts; z.invalidIdx = i; break; }
    if (!canInvalidate && z.filledTs) break;
  }
  return z;
}

/** Bölgenin verilen andaki durumu (geleceği görmeden). */
export function zoneState(z: Zone, at: number): ZoneState {
  if (z.invalidatedTs && z.invalidatedTs <= at) return "invalidated";
  if (z.filledTs && z.filledTs <= at) return "filled";
  if (z.midTs && z.midTs <= at) return "mitigated";
  if (z.tappedTs && z.tappedTs <= at) return "tapped";
  return "fresh";
}
export const ZONE_STATE_LABEL: Record<ZoneState, string> = {
  fresh: "Dokunulmamış", tapped: "Dokunuldu", mitigated: "Ortaya ulaştı", filled: "Doldu", invalidated: "Geçersiz",
};

const contiguous = (bars: Bar[], a: number, b: number, ms: number) => bars[b].t - bars[a].t === (b - a) * ms;

/**
 * KURAL (Brief 6.2): bullish FVG (BISI) bar[i-2].high < bar[i].low; bearish FVG (SIBI) bar[i-2].low > bar[i].high.
 * Ancak 3. mum kapanınca oluşur. Boşluk >= max(tick, ATR oranı) olmalı. Araya seans arası veya eksik
 * dakika giren üçlüler sayılmaz.
 */
export function fvgSeeds(bars: Bar[], atr: number[], tf: TF, tick: number, p: Params): Seed[] {
  const out: Seed[] = [], ms = TF_MS[tf];
  for (let i = 2; i < bars.length; i++) {
    const a = bars[i - 2], c = bars[i];
    const up = a.h < c.l, dn = a.l > c.h;
    if (!up && !dn) continue;
    if (ms <= 3_600_000 && !contiguous(bars, i - 2, i, ms)) continue;
    const bottom = up ? a.h : c.h, top = up ? c.l : a.l, at = atr[i - 1];
    if (top - bottom < Math.max(tick * p.fvgMinTicks, at > 0 ? at * p.fvgMinAtr : 0)) continue;
    out.push({ type: "fvg", dir: up ? "bull" : "bear", top, bottom, t: bars[i - 1].t, confirmIdx: i });
  }
  return out;
}

export function buildZones(
  bars: Bar[], atr: number[], disp: Int8Array, swings: Swing[], structure: EngineEvent[], days: DayCtx[], tf: TF, tick: number, p: Params,
): Zone[] {
  const out: Zone[] = [];
  const track = (s: Seed, inv = true) => { const z = trackZone(bars, tf, s, p.zoneMaxBars, inv); out.push(z); return z; };

  /* ---- FVG ve Inversion FVG: gövdeyle ters kırılan FVG'nin rolü değişir ---- */
  const fvgs = fvgSeeds(bars, atr, tf, tick, p);
  const fvgAt = new Map<number, Dir>();
  for (const f of fvgs) {
    fvgAt.set(f.confirmIdx, f.dir);
    const z = track(f);
    if (z.invalidIdx !== undefined)
      track({ type: "ifvg", dir: f.dir === "bull" ? "bear" : "bull", top: f.top, bottom: f.bottom, t: bars[z.invalidIdx].t, confirmIdx: z.invalidIdx, srcId: z.id });
  }

  /* ---- BPR: zıt yönlü iki FVG'nin kesişimi; yön, sonradan oluşan FVG'nin yönüdür ---- */
  for (let b = 1; b < fvgs.length; b++)
    for (let a = b - 1; a >= 0 && fvgs[b].confirmIdx - fvgs[a].confirmIdx <= p.bprMaxBars; a--) {
      if (fvgs[a].dir === fvgs[b].dir) continue;
      const top = Math.min(fvgs[a].top, fvgs[b].top), bottom = Math.max(fvgs[a].bottom, fvgs[b].bottom);
      if (top - bottom < tick * Math.max(1, p.fvgMinTicks)) continue;
      track({ type: "bpr", dir: fvgs[b].dir, top, bottom, t: fvgs[b].t, confirmIdx: fvgs[b].confirmIdx });
      break;
    }

  /* ---- Volume Imbalance: ardışık iki gövde arasında boşluk var, fitiller üst üste biniyor ---- */
  for (let i = 1; i < bars.length; i++) {
    const a = bars[i - 1], b = bars[i];
    if (!contiguous(bars, i - 1, i, TF_MS[tf]) && TF_MS[tf] <= 3_600_000) continue;
    const aT = Math.max(a.o, a.c), aB = Math.min(a.o, a.c), bT = Math.max(b.o, b.c), bB = Math.min(b.o, b.c);
    if (bB - aT >= tick * p.viMinTicks && b.l <= a.h) track({ type: "vi", dir: "bull", top: bB, bottom: aT, t: a.t, confirmIdx: i });
    else if (aB - bT >= tick * p.viMinTicks && b.h >= a.l) track({ type: "vi", dir: "bear", top: aB, bottom: bT, t: a.t, confirmIdx: i });
  }

  /*
   * ---- Order Block: displacement'tan hemen önceki SON ters mum. ----
   * Bölge tam mum [low, high] ya da "gövde" seçeneğinde [low, open] / [open, high].
   * Geçerlilik: hareket FVG bırakmalı ve/veya bir swing kırmalı; OB ancak bu şart görülünce teyit edilir.
   * Öbür ucun ötesinde kapanış OB'yi bozar: OB ile bozulma arasında önceki swing'in likiditesi alındıysa
   * Breaker, alınmadıysa Mitigation Block olur.
   */
  const breakAt = new Map<string, number>();
  for (const e of structure) breakAt.set(e.dir + e.i, e.i);
  const obSeen = new Set<string>();
  for (let d = 1; d < bars.length; d++) {
    if (!disp[d]) continue;
    const dir: Dir = disp[d] > 0 ? "bull" : "bear", up = dir === "bull";
    let k = d - 1;
    while (k >= 0 && k >= d - p.obLookback && !(up ? bars[k].c < bars[k].o : bars[k].c > bars[k].o)) k--;
    if (k < 0 || k < d - p.obLookback || obSeen.has(dir + k)) continue;
    let gi = -1, bi = -1;
    for (const j of [d, d + 1]) if (gi < 0 && fvgAt.get(j) === dir) gi = j;
    for (let j = d; j <= d + p.obBreakBars && bi < 0; j++) if (breakAt.has(dir + j)) bi = j;
    const conf = p.obNeed === "fvg" ? gi : p.obNeed === "break" ? bi
      : p.obNeed === "both" ? (gi < 0 || bi < 0 ? -1 : Math.max(gi, bi))
      : gi < 0 ? bi : bi < 0 ? gi : Math.min(gi, bi);
    if (conf < 0) continue;
    obSeen.add(dir + k);
    const c = bars[k], full = p.obZone === "full";
    const top = up && !full ? c.o : c.h, bottom = !up && !full ? c.o : c.l;
    const ob = track({ type: "ob", dir, top, bottom, mid: full ? (c.h + c.l) / 2 : (c.o + c.c) / 2, t: c.t, confirmIdx: conf });

    /* Propulsion Block: OB'ye ilk dokunan mum, ardından 5 mum içinde aynı yönde displacement gelirse. */
    if (ob.tapIdx !== undefined) {
      for (let j = ob.tapIdx + 1; j <= ob.tapIdx + 5 && j < bars.length; j++) {
        if (ob.invalidIdx !== undefined && j >= ob.invalidIdx) break;
        if (disp[j] !== (up ? 1 : -1)) continue;
        const q = bars[ob.tapIdx];
        track({ type: "propulsion", dir, top: q.h, bottom: q.l, t: q.t, confirmIdx: j, srcId: ob.id });
        break;
      }
    }
    if (ob.invalidIdx !== undefined) {
      const want = up ? "high" : "low";
      let ref: Swing | null = null;
      for (let s = lowerBound(swings, bars[k].t) - 1; s >= 0; s--) if (swings[s].kind === want && swings[s].confirmIdx <= conf) { ref = swings[s]; break; }
      const [lo, hi] = minMax(bars, k + 1, ob.invalidIdx - 1);
      const raided = !!ref && (up ? hi > ref.price : lo < ref.price);
      track({ type: raided ? "breaker" : "mitigation", dir: up ? "bear" : "bull", top, bottom, mid: ob.mid, t: bars[ob.invalidIdx].t, confirmIdx: ob.invalidIdx, srcId: ob.id });
    }
  }

  /* ---- Rejection Block: teyitli swing ucundaki uzun fitil; bölge gövde ucundan fitil ucuna ---- */
  for (const s of swings) {
    const b = bars[s.i], range = b.h - b.l, a = atr[s.i];
    if (!(range > 0) || !(a > 0)) continue;
    const top = s.kind === "high" ? b.h : Math.min(b.o, b.c), bottom = s.kind === "high" ? Math.max(b.o, b.c) : b.l;
    const wick = top - bottom;
    if (wick / range >= p.rejWickRatio && wick >= p.rejMinAtr * a)
      track({ type: "rejection", dir: s.kind === "high" ? "bear" : "bull", top, bottom, t: b.t, confirmIdx: s.confirmIdx });
  }

  /* ---- Liquidity Void: en az N ardışık, geniş gövdeli, aynı yönlü mum ve en az iki FVG. Seri bitince teyit. ---- */
  for (let i = 1; i < bars.length; ) {
    const s = Math.sign(bars[i].c - bars[i].o);
    let j = i;
    const strong = (x: Bar) => Math.sign(x.c - x.o) === s && Math.abs(x.c - x.o) >= 0.6 * (x.h - x.l);
    while (s !== 0 && j < bars.length && strong(bars[j])) j++;
    if (j === i) { i++; continue; }
    if (j < bars.length && j - i >= p.voidMinBars && Math.abs(bars[j - 1].c - bars[i].o) >= p.voidMinAtr * atr[i - 1]) {
      const dir: Dir = s > 0 ? "bull" : "bear";
      const inside = fvgs.filter((f) => f.dir === dir && f.confirmIdx > i && f.confirmIdx <= j);
      if (inside.length >= 2)
        track({ type: "void", dir, top: Math.max(...inside.map((f) => f.top)), bottom: Math.min(...inside.map((f) => f.bottom)), t: bars[i].t, confirmIdx: j });
    }
    i = j;
  }

  /* ---- NDOG / NWOG: 17:00 kapanışı ile 18:00 açılışı (hafta başında cuma-pazar) arasındaki boşluk ---- */
  if (TF_MS[tf] <= 3_600_000)
    for (let k = 1; k < days.length; k++) {
      const d = days[k], a = bars[d.start - 1], b = bars[d.start];
      if (b.t - sessionTime(d.day, "18:00") > 30 * MIN) continue;
      if (Math.abs(b.o - a.c) < tick) continue;
      const wd = weekday(d.day), week = wd === 1 || (wd === 2 && isHoliday(addDays(d.day, -1)));
      track({ type: week ? "nwog" : "ndog", dir: b.o > a.c ? "bull" : "bear", top: Math.max(a.c, b.o), bottom: Math.min(a.c, b.o), t: b.t, confirmIdx: d.start }, false);
    }
  return out.sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : 1));
}

/* ================= Dealing range, premium/discount, OTE (Brief 6.1) ================= */

/** Geri çekilme seviyesi: yükseliş bacağında high - p x aralık, düşüşte low + p x aralık. */
export const retrace = (r: DealingRange, p: number) => (r.dir === "bull" ? r.high - p * (r.high - r.low) : r.low + p * (r.high - r.low));
/** Fiyatın aralıktaki konumu: > 0,5 premium, < 0,5 discount. */
export const rangePos = (r: DealingRange, price: number) => (price - r.low) / (r.high - r.low);
export const oteOf = (r: DealingRange) => ({
  eq: (r.high + r.low) / 2, a: retrace(r, 0.62), sweet: retrace(r, 0.705), b: retrace(r, 0.79), ext27: retrace(r, -0.27), ext62: retrace(r, -0.62),
});

/** Verilen anda (atIdx dahil) geçerli dealing range. "swing": son teyitli büyük tepe ve dip, sonrasındaki uçlarla genişletilir. */
export function dealingRange(bars: Bar[], rangeSwings: Swing[], days: DayCtx[], atIdx: number, p: Params): DealingRange | null {
  const now = bars[atIdx];
  if (!now) return null;
  const mk = (low: number, high: number, lowT: number, highT: number, source: string): DealingRange | null =>
    high > low ? { low, high, dir: highT >= lowT ? "bull" : "bear", fromT: Math.min(lowT, highT), toT: Math.max(lowT, highT), source } : null;
  if (p.rangeMode === "manual")
    return p.manualLow !== null && p.manualHigh !== null
      ? mk(Math.min(p.manualLow, p.manualHigh), Math.max(p.manualLow, p.manualHigh), now.t, now.t, "Elle") : null;
  if (p.rangeMode === "swing") {
    let H: Swing | null = null, L: Swing | null = null;
    for (let k = rangeSwings.length - 1; k >= 0 && !(H && L); k--) {
      const s = rangeSwings[k];
      if (s.confirmIdx > atIdx) continue;
      if (s.kind === "high") H ??= s; else L ??= s;
    }
    if (!H || !L) return null;
    let hi = H.price, hT = H.t, lo = L.price, lT = L.t;
    for (let i = Math.min(H.i, L.i); i <= atIdx; i++) {
      if (bars[i].h > hi) { hi = bars[i].h; hT = bars[i].t; }
      if (bars[i].l < lo) { lo = bars[i].l; lT = bars[i].t; }
    }
    return mk(lo, hi, lT, hT, "Son swing bacağı");
  }
  const d = days.find((x) => x.start <= atIdx && atIdx < x.end);
  if (!d) return null;
  if (p.rangeMode === "prevDay") return d.prev && mk(d.prev.l, d.prev.h, d.prev.lT, d.prev.hT, "Önceki gün");
  let hi = -Infinity, lo = Infinity, hT = 0, lT = 0;
  const cash = sessionTime(d.day, "09:30");
  for (let i = d.start; i <= atIdx && (p.rangeMode === "day" || bars[i].t < cash); i++) {
    if (bars[i].h > hi) { hi = bars[i].h; hT = bars[i].t; }
    if (bars[i].l < lo) { lo = bars[i].l; lT = bars[i].t; }
  }
  return mk(lo, hi, lT, hT, p.rangeMode === "day" ? "Günün aralığı" : "Gece aralığı");
}
