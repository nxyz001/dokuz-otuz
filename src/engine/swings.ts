import { Bar, Swing, TF } from "./types";
import { closeTs } from "./bars";

/**
 * KURAL (Brief 5.1): swing high = high'ı solundaki ve sağındaki n mumun high'ından büyük mum;
 * swing low bunun tersi. Swing ancak sağdaki n. mum kapanınca teyit edilir (confirmIdx).
 * allowEqual: soldaki mumlarla eşitliğe izin verir.
 */
export function findSwings(bars: Bar[], tf: TF, n: number, allowEqual = false): Swing[] {
  const out: Swing[] = [];
  let lastH = NaN, lastL = NaN;
  for (let i = n; i + n < bars.length; i++) {
    let hi = true, lo = true;
    for (let k = 1; k <= n && (hi || lo); k++) {
      const a = bars[i - k], b = bars[i + k], x = bars[i];
      if (hi && !((allowEqual ? x.h >= a.h : x.h > a.h) && x.h > b.h)) hi = false;
      if (lo && !((allowEqual ? x.l <= a.l : x.l < a.l) && x.l < b.l)) lo = false;
    }
    const base = { i, t: bars[i].t, confirmIdx: i + n, ts: closeTs(bars[i + n], tf) };
    if (hi) {
      const p = bars[i].h;
      out.push({ ...base, kind: "high", price: p, label: isNaN(lastH) ? "H" : p > lastH ? "HH" : "LH" });
      lastH = p;
    }
    if (lo) {
      const p = bars[i].l;
      out.push({ ...base, kind: "low", price: p, label: isNaN(lastL) ? "L" : p < lastL ? "LL" : "HL" });
      lastL = p;
    }
  }
  markIntermediate(out);
  return out;
}

/**
 * KURAL (Brief 5.1, ikinci aşama): iki yanındaki kısa vadeli diplerden daha düşük olan kısa vadeli dip
 * orta vadeli diptir (ITL); tepede tersi (ITH). Sağdaki swing teyit edilince bilinir.
 */
function markIntermediate(swings: Swing[]) {
  for (const kind of ["high", "low"] as const) {
    const s = swings.filter((x) => x.kind === kind), sg = kind === "high" ? 1 : -1;
    for (let i = 1; i + 1 < s.length; i++)
      if (sg * s[i].price > sg * s[i - 1].price && sg * s[i].price > sg * s[i + 1].price) s[i].intermediateTs = s[i + 1].ts;
  }
}

/**
 * KURAL (Brief 5.3): displacement = |close-open| >= k x ATR ve gövde/(high-low) >= oran.
 * ATR bir önceki mumdan alınır; böylece büyük mum kendi eşiğini yükseltmez.
 * Dönüş: 1 yukarı, -1 aşağı, 0 yok.
 */
export function findDisplacement(bars: Bar[], atr: number[], k: number, bodyRatio: number): Int8Array {
  const out = new Int8Array(bars.length);
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], body = Math.abs(b.c - b.o), range = b.h - b.l, a = atr[i - 1];
    if (range > 0 && a > 0 && body >= k * a && body / range >= bodyRatio) out[i] = b.c > b.o ? 1 : -1;
  }
  return out;
}
