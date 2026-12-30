import { Bar, TF, TF_MS } from "./types";
import { DAY, HOUR, MIN, NY, sessionTime, toLocal, tradingDay } from "./time";

/** İlk indeks i öyle ki bars[i].t >= t */
export function lowerBound(bars: { t: number }[], t: number): number {
  let a = 0, b = bars.length;
  while (a < b) { const m = (a + b) >> 1; if (bars[m].t < t) a = m + 1; else b = m; }
  return a;
}

/**
 * Yeniden örnekleme. 1 saate kadar olan dilimler saat başına hizalanır; 4s ve günlük mumlar
 * NY işlem gününe göre (ET 18:00 başlangıç) gruplanır. Eksik dakikalar doldurulmaz.
 */
export function resample(bars: Bar[], tf: TF): Bar[] {
  const ms = TF_MS[tf], out: Bar[] = [];
  let key = NaN, cur: Bar | null = null;
  let day = "", dayStart = 0;
  for (const b of bars) {
    let k: number;
    if (ms <= HOUR) k = Math.floor(b.t / ms) * ms;
    else {
      const d = tradingDay(b.t);
      if (d !== day) { day = d; dayStart = sessionTime(d, "18:00"); }
      k = tf === "1d" ? dayStart : dayStart + Math.floor((b.t - dayStart) / ms) * ms;
    }
    if (k !== key || !cur) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; out.push(cur); key = k; }
    else {
      if (b.h > cur.h) cur.h = b.h;
      if (b.l < cur.l) cur.l = b.l;
      cur.c = b.c; cur.v += b.v;
    }
  }
  return out;
}

/** Mumun kapanış anı. Günlük mum 23 saatlik seansla (17:00 ET) biter. */
export const closeTs = (b: Bar, tf: TF) => b.t + (tf === "1d" ? 23 * HOUR : TF_MS[tf]);

/** Wilder ATR. atr[i], i dahil geçmişten hesaplanır; yeterli geçmiş yoksa NaN. */
export function atrSeries(bars: Bar[], period: number): number[] {
  const out = new Array<number>(bars.length).fill(NaN);
  let sum = 0, prev = NaN;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], pc = i ? bars[i - 1].c : b.o;
    const tr = Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
    if (i < period) { sum += tr; if (i === period - 1) prev = out[i] = sum / period; }
    else prev = out[i] = (prev * (period - 1) + tr) / period;
  }
  return out;
}

/** Verilen anı içeren mumun sırası. Boşluktaki an önceki muma düşer; aralığın dışındaysa -1. */
export function barAt(bars: Bar[], tf: TF, t: number): number {
  const i = lowerBound(bars, t + 1) - 1; return i < 0 || (i === bars.length - 1 && t >= closeTs(bars[i], tf)) ? -1 : i;
}
export interface Gap { from: number; to: number; minutes: number }
/**
 * Eksik mumları işaretler, doldurmaz. 17:00-18:00 ET arası, hafta sonu ve seans dışı
 * kapanışlar beklenen boşluktur, sayılmaz.
 */
export function findGaps(bars: Bar[], tf: TF): Gap[] {
  const ms = TF_MS[tf], out: Gap[] = [];
  if (ms > HOUR) return out;
  for (let i = 1; i < bars.length; i++) {
    const a = bars[i - 1].t + ms, b = bars[i].t;
    if (b <= a) continue;
    if (tradingDay(bars[i - 1].t) !== tradingDay(bars[i].t)) continue;
    const m = Math.floor((((toLocal(a, NY) % DAY) + DAY) % DAY) / MIN);
    if (m >= 17 * 60 && m < 18 * 60) continue;
    out.push({ from: a, to: b, minutes: Math.round((b - a) / MIN) });
  }
  return out;
}
