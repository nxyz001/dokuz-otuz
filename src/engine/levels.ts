import { Bar, EngineEvent, Level, LevelType, Swing, TF, TF_MS } from "./types";
import { Params, RefSet } from "./params";
import { closeTs, lowerBound } from "./bars";
import { HOUR, MIN, addDays, isHoliday, sessionTime, sessionWindow, tradingDay, weekday } from "./time";

export interface HL { h: number; l: number; hT: number; lT: number; end: number }
export interface DayCtx {
  day: string; start: number; end: number; // bars[start, end)
  /** Gün yarım: ya veri seti ortasında başlıyor ya da içinde 2 saatten uzun boşluk var. PDH/PDL kaynağı olamaz. */
  partial: boolean;
  h: number; l: number; hT: number; lT: number;
  asia: HL | null; london: HL | null; on: HL | null; pm: HL | null; r915: HL | null;
  midnight: Bar | null; open830: Bar | null; open930: Bar | null;
  /** Önceki işlem günü (varsa ve eksik değilse) */
  prev: DayCtx | null;
  /** 16:00 nakit kapanışı (16:00'dan önceki son mum) */
  cashClose: number | null;
}

/** Pencerenin yüksek/düşüğü. İçinde tol'dan uzun veri boşluğu varsa null: yarım aralıktan seviye üretilmez. */
function hl(bars: Bar[], a: number, b: number, tol: number, ms: number): HL | null {
  let i = lowerBound(bars, a);
  if (i >= bars.length || bars[i].t >= b || bars[i].t > a + tol) return null;
  const r: HL = { h: -Infinity, l: Infinity, hT: 0, lT: 0, end: b };
  for (let k = i; k + 1 < bars.length && bars[k].t < b; k++) if (Math.min(b, bars[k + 1].t) - bars[k].t - ms > tol) return null;
  for (; i < bars.length && bars[i].t < b; i++) {
    if (bars[i].h > r.h) { r.h = bars[i].h; r.hT = bars[i].t; }
    if (bars[i].l < r.l) { r.l = bars[i].l; r.lT = bars[i].t; }
  }
  return r;
}
const at = (bars: Bar[], t: number) => { const i = lowerBound(bars, t); return bars[i]?.t === t ? bars[i] : null; };

/**
 * İşlem günlerini ayırır ve referansları hesaplar (Brief 2-3): Asya, Londra, gece (18:00-09:30),
 * pre-market, 09:15-09:30, gece yarısı/08:30/09:30 açılışları. Verisi olmayan seans null kalır.
 */
export function buildDays(bars: Bar[], tf: TF, p: Params): DayCtx[] {
  const out: DayCtx[] = [];
  const ms = TF_MS[tf], tol = Math.max(30 * MIN, ms);
  for (let i = 0; i < bars.length; ) {
    const day = tradingDay(bars[i].t);
    const endT = sessionTime(day, "17:00") + HOUR;
    let j = i, h = -Infinity, l = Infinity, hT = 0, lT = 0, hole = false;
    for (; j < bars.length && bars[j].t < endT && (j === i || tradingDay(bars[j].t) === day); j++) {
      if (j > i && ms <= HOUR && bars[j].t - bars[j - 1].t - ms > 2 * HOUR) hole = true;
      if (bars[j].h > h) { h = bars[j].h; hT = bars[j].t; }
      if (bars[j].l < l) { l = bars[j].l; lT = bars[j].t; }
    }
    const seg = bars.slice(i, j);
    const open = sessionTime(day, "18:00"), cash = sessionTime(day, "09:30"), c16 = sessionTime(day, "16:00");
    const first = bars[i].t;
    // Veri setinin ilk günü seans ortasından başlayabilir.
    const partial = hole || (out.length === 0 && first > open + tol && Math.abs(first - cash) > tol);
    const ci = lowerBound(seg, c16) - 1;
    const win = (w: { start: string; end: string }) => hl(seg, ...sessionWindow(day, w), tol, ms);
    out.push({
      day, start: i, end: j, partial, h, l, hT, lT,
      asia: win(p.sessions.asia), london: win(p.sessions.london),
      on: hl(seg, open, cash, tol, ms), pm: win({ start: p.premarketStart, end: "09:30" }), r915: win({ start: "09:15", end: "09:30" }),
      midnight: at(seg, sessionTime(day, "00:00")), open830: at(seg, sessionTime(day, "08:30")), open930: at(seg, cash),
      prev: out.length && !out[out.length - 1].partial ? out[out.length - 1] : null,
      cashClose: ci >= 0 && seg[ci].t >= cash ? seg[ci].c : null,
    });
    i = j;
  }
  return out;
}

/** Seçilen Judas referansının yüksek/düşüğü. */
export function refOf(d: DayCtx, r: RefSet): { h: number; l: number } | null {
  if (r === "pd") return d.prev ? { h: d.prev.h, l: d.prev.l } : null;
  return d[r];
}

const monday = (day: string) => addDays(day, -((weekday(day) + 6) % 7));

/** Seans ve gün referanslarından likidite seviyeleri üretir. Her seviye ancak seansı bitince bilinir. */
export function sessionLevels(days: DayCtx[], tf: TF): Level[] {
  const out: Level[] = [];
  type Week = { h: number; l: number; hT: number; lT: number; ok: boolean };
  let wk = "", cur: Week | null = null, prevWk: Week | null = null;
  for (const d of days) {
    const from0 = sessionTime(d.day, "18:00"), to = sessionTime(d.day, "17:00");
    const add = (type: LevelType, side: Level["side"], price: number, from: number, originT: number, end = to) =>
      out.push({ id: `${type}-${d.day}`, type, side, price, day: d.day, from, to: end, originT });
    if (d.prev) { add("PDH", "high", d.prev.h, from0, d.prev.hT); add("PDL", "low", d.prev.l, from0, d.prev.lT); }
    const w = monday(d.day);
    if (w !== wk) {
      prevWk = cur;
      const wd = weekday(d.day);
      cur = { h: -Infinity, l: Infinity, hT: 0, lT: 0, ok: !d.partial && (wd === 1 || (wd === 2 && isHoliday(w)) || wk !== "") };
      wk = w;
      if (prevWk?.ok) {
        const wEnd = sessionTime(addDays(w, 4), "17:00");
        add("PWH", "high", prevWk.h, from0, prevWk.hT, wEnd); add("PWL", "low", prevWk.l, from0, prevWk.lT, wEnd);
      }
    }
    if (d.partial) cur!.ok = false;
    if (d.h > cur!.h) { cur!.h = d.h; cur!.hT = d.hT; }
    if (d.l < cur!.l) { cur!.l = d.l; cur!.lT = d.lT; }
    const pair = (x: HL | null, a: LevelType, b: LevelType) => {
      if (x) { add(a, "high", x.h, x.end, x.hT); add(b, "low", x.l, x.end, x.lT); }
    };
    if (TF_MS[tf] > HOUR) continue;
    pair(d.asia, "ASIA_H", "ASIA_L"); pair(d.london, "LON_H", "LON_L");
    if (TF_MS[tf] > 15 * MIN) continue;
    pair(d.on, "ON_H", "ON_L"); pair(d.pm, "PM_H", "PM_L"); pair(d.r915, "R915_H", "R915_L");
    const op = (b: Bar | null, t: LevelType) => b && add(t, "open", b.o, closeTs(b, tf), b.t);
    op(d.midnight, "MIDNIGHT"); op(d.open830, "OPEN_830"); op(d.open930, "OPEN_930");
  }
  return out;
}

/**
 * KURAL (Brief 3): eşit tepe/dip = birbirine tolerans kadar yakın iki swing; arada ikisini de
 * aşan mum olmamalı. Tolerans = max(tick x tolTicks, ATR x tolAtr). İkinci swing teyit edilince bilinir.
 */
export function equalLevels(bars: Bar[], swings: Swing[], atr: number[], tick: number, p: Params): Level[] {
  const out: Level[] = [];
  for (const kind of ["high", "low"] as const) {
    const s = swings.filter((x) => x.kind === kind), sg = kind === "high" ? 1 : -1;
    for (let b = 1; b < s.length; b++) {
      const a = atr[s[b].i];
      const tol = Math.max(tick * p.eqTolTicks, a > 0 ? a * p.eqTolAtr : 0);
      for (let k = b - 1; k >= 0 && s[b].i - s[k].i <= p.eqMaxBars; k--) {
        if (Math.abs(s[b].price - s[k].price) > tol) {
          if (sg * s[k].price > sg * s[b].price) break; // arada daha uç bir swing var
          continue;
        }
        const price = kind === "high" ? Math.max(s[b].price, s[k].price) : Math.min(s[b].price, s[k].price);
        let clean = true;
        for (let i = s[k].i + 1; i < s[b].i && clean; i++) clean = kind === "high" ? bars[i].h <= price : bars[i].l >= price;
        if (clean) out.push({
          id: `EQ${kind}-${s[k].t}-${s[b].t}`, type: kind === "high" ? "EQH" : "EQL", side: kind, price,
          day: tradingDay(s[b].t), from: s[b].ts, to: s[b].ts + p.oldMaxHours * HOUR, originT: s[k].t,
        });
        break;
      }
    }
  }
  return out;
}

/** Old High / Old Low (Brief 6.2): büyük fraktal swing'ler, belirli süre boyunca likidite seviyesi sayılır. */
export const oldLevels = (big: Swing[], p: Params): Level[] => big.map((s) => ({
  id: `OLD-${s.kind}-${s.t}`, type: s.kind === "high" ? "OLD_H" : "OLD_L", side: s.kind, price: s.price,
  day: tradingDay(s.t), from: s.ts, to: s.ts + p.oldMaxHours * HOUR, originT: s.t,
}));

export interface SweepHit { idx: number; breach: number; extreme: number; extremeIdx: number }
/**
 * KURAL (Brief 3): sweep_high = high > seviye ve close < seviye; sweep_low tersi.
 * "wick": geri dönen mumun kendisi de fitille seviyeyi aşmış olmalı. "return" (gevşek): aşımdan sonra
 * N mum içinde seviyenin içine kapanış yeter. Seviye uzun süre dışarıda kalırsa kırılmış sayılır.
 * Fiyat zaten seviyenin ötesindeyse önce içeri kapanması beklenir.
 */
export function scanSweep(
  bars: Bar[], price: number, side: "high" | "low", from: number, to: number,
  p: Pick<Params, "sweepMode" | "sweepReturnBars" | "sweepMaxBeyondBars">,
): { hit?: SweepHit; brokenIdx?: number } {
  const hi = side === "high";
  const inside = (x: number) => (hi ? x < price : x > price);
  const limit = p.sweepMode === "wick" ? p.sweepMaxBeyondBars : p.sweepReturnBars;
  let armed = from > 0 ? !(hi ? bars[from - 1].c > price : bars[from - 1].c < price) : true;
  let breach = -1, ext = 0, extIdx = 0;
  for (let i = from; i < to; i++) {
    const b = bars[i];
    if (!armed) { if (inside(b.c)) armed = true; continue; }
    const beyond = hi ? b.h > price : b.l < price;
    if (breach < 0) { if (!beyond) continue; breach = i; ext = hi ? b.h : b.l; extIdx = i; }
    if (hi ? b.h > ext : b.l < ext) { ext = hi ? b.h : b.l; extIdx = i; }
    if (i - breach > limit) return { brokenIdx: i };
    if (inside(b.c) && (p.sweepMode === "return" || beyond)) return { hit: { idx: i, breach, extreme: ext, extremeIdx: extIdx } };
  }
  return {};
}

/** Tüm seviyeleri tarar; her süpürmeyi olay olarak kaydeder (seviye, saat, aşım tick'i, dönüş dakikası). */
export function sweepLevels(bars: Bar[], levels: Level[], tf: TF, tick: number, p: Params): EngineEvent[] {
  const out: EngineEvent[] = [];
  for (const lv of levels) {
    if (lv.side === "open") continue;
    const a = lowerBound(bars, lv.from), b = lowerBound(bars, lv.to);
    const r = scanSweep(bars, lv.price, lv.side, a, b, p);
    if (r.brokenIdx !== undefined) lv.brokenTs = closeTs(bars[r.brokenIdx], tf);
    if (!r.hit) continue;
    const { idx, breach, extreme, extremeIdx } = r.hit;
    lv.sweptTs = closeTs(bars[idx], tf);
    out.push({
      id: `sweep-${lv.id}`, type: "sweep", dir: lv.side === "high" ? "bear" : "bull",
      ts: lv.sweptTs, i: idx, t: bars[idx].t, price: lv.price, refT: lv.originT, refPrice: lv.price, refLabel: lv.type, refId: lv.id,
      meta: {
        ticks: Math.round(Math.abs(extreme - lv.price) / tick), minutes: Math.round((bars[idx].t - bars[breach].t) / MIN),
        extreme, extremeT: bars[extremeIdx].t, turtle: /^(OLD|EQ)/.test(lv.type),
      },
    });
  }
  return out.sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : 1));
}
