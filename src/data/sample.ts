/**
 * Sentetik örnek veri. Tamamen rastgele yürüyüştür: saat dilimine göre değişen oynaklık ve oynaklık
 * kümelenmesi vardır, ama yön, "Judas" ya da başka bir ICT davranışı BİLEREK gömülmemiştir. Bu yüzden
 * bu veriden çıkan oranlar, kuralların salt şansla ürettiği oranlardır ve istatistiklerde kıyas olarak kullanılır.
 * Gün tohumlu olduğu için aynı gün her zaman aynı mumları verir.
 */
import type { Bar } from "@/engine/types";
import { MIN, addDays, isHoliday, sessionTime, weekday } from "@/engine/time";

export type Sym = "NQ" | "NAS100" | "ES" | "YM";
const ANCHOR = "2025-12-01";
const SPEC: Record<Sym, { start: number; tick: number; beta: number; own: number }> = {
  NQ: { start: 25400, tick: 0.25, beta: 1, own: 0.35 },
  NAS100: { start: 25340, tick: 0.1, beta: 1, own: 0.35 },
  ES: { start: 6850, tick: 0.25, beta: 0.68, own: 0.3 },
  YM: { start: 47600, tick: 1, beta: 0.55, own: 0.38 },
};

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let spare: number | null = null;
  const n = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    const r = Math.sqrt(-2 * Math.log(1 - u())), th = 2 * Math.PI * u();
    spare = r * Math.sin(th); return r * Math.cos(th);
  };
  return { u, n };
}

/** ET dakikasına göre göreli oynaklık (18:00'den itibaren geçen dakika) */
function volAt(m: number): number {
  const et = (18 * 60 + m) % 1440;
  if (et >= 1080 || et < 120) return et >= 1200 || et < 60 ? 0.5 : 0.4;
  if (et < 300) return 0.75;
  if (et < 480) return 0.6;
  if (et < 570) return et >= 510 && et < 525 ? 1.3 : 0.85;
  if (et < 960) { const k = et - 570; return 1.15 + 1.5 * Math.exp(-k / 25) - (et >= 690 && et < 780 ? 0.35 : 0) + (et >= 930 ? 0.4 : 0); }
  return 0.35;
}

const store = new Map<Sym, { day: string; price: number; bars: Bar[] }>();
const STEPS = 6;

/** İstenen ana kadar olan (kapanmış) tüm örnek 1m mumları üretir ve bellekte tutar. */
export function sampleBars(sym: Sym, until: number): Bar[] {
  const sp = SPEC[sym];
  let st = store.get(sym);
  if (!st) store.set(sym, (st = { day: ANCHOR, price: Math.log(sp.start), bars: [] }));
  const quant = (x: number) => Math.round(x / sp.tick) * sp.tick;
  const gen = (day: string, p0: number): { bars: Bar[]; price: number } => {
    const base = sessionTime(day, "18:00"), mk = rng("mkt" + day), me = rng((sym === "NAS100" ? "NQ" : sym) + day);
    const dayVol = Math.exp(0.35 * mk.n()), bars: Bar[] = [];
    let p = p0 + sp.beta * 0.0006 * mk.n(), lv = 0;
    for (let m = 0; m < 1380; m++) {
      lv = 0.94 * lv + 0.2 * mk.n(); // oynaklık kümelenmesi
      const s = (0.00026 * volAt(m) * dayVol * Math.exp(lv - 0.1)) / Math.sqrt(STEPS);
      const o = p; let h = p, l = p;
      for (let k = 0; k < STEPS; k++) {
        p += s * (sp.beta * mk.n() + sp.own * me.n());
        if (p > h) h = p; if (p < l) l = p;
      }
      bars.push({ t: base + m * MIN, o: quant(Math.exp(o)), h: quant(Math.exp(h)), l: quant(Math.exp(l)), c: quant(Math.exp(p)), v: Math.round(350 * volAt(m) * Math.exp(lv) * (0.6 + me.u())) });
    }
    return { bars, price: p };
  };
  for (;;) {
    const end = sessionTime(st.day, "17:00");
    if (end > until) break;
    if (weekday(st.day) >= 1 && weekday(st.day) <= 5 && !isHoliday(st.day)) {
      const g = gen(st.day, st.price); st.bars.push(...g.bars); st.price = g.price;
    }
    st.day = addDays(st.day, 1);
  }
  if (weekday(st.day) >= 1 && weekday(st.day) <= 5 && !isHoliday(st.day) && sessionTime(st.day, "18:00") < until)
    return st.bars.concat(gen(st.day, st.price).bars.filter((b) => b.t + MIN <= until));
  // Bellekte daha ileri günler varsa istenen andan sonrasını verme
  const n = st.bars.length;
  return n && st.bars[n - 1].t + MIN > until ? st.bars.filter((b) => b.t + MIN <= until) : st.bars;
}
