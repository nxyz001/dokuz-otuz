import type { Dir, LevelType } from "./types";
import type { FullAnalysis } from "./analyze";
import { closeTs, lowerBound } from "./bars";
import { sessionTime } from "./time";

/** Günün öyküsü: basit görünümde grafikteki numaralar ve yanındaki cümleler. */
export interface StoryItem { n: number; ts: number; i: number; dir: Dir; text: string; level: number | null; levelFrom: number | null }

/** Kısa aralıklar (pre-market, 9:15–9:30) burada yoktur: aynı anda iki yanı da geçilip öyküyü karıştırır. */
const OWNER: Partial<Record<LevelType, string>> = {
  PDH: "önceki günün", PDL: "önceki günün", PWH: "geçen haftanın", PWL: "geçen haftanın", ASIA_H: "Asya seansının", ASIA_L: "Asya seansının",
  LON_H: "Londra seansının", LON_L: "Londra seansının", ON_H: "gecenin", ON_L: "gecenin",
};
/** Liste ve grafikte seviye adı: "Önceki günün en yükseği" */
export const levelName = (t: LevelType) => { const o = OWNER[t]; return o ? `${o[0].toLocaleUpperCase("tr")}${o.slice(1)} en ${/H$/.test(t) ? "yükseği" : "düşüğü"}` : ""; };

export function dayStory(a: FullAnalysis, day: string, at: number, max = 6): StoryItem[] {
  const d = a.days.find((x) => x.day === day); if (!d) return [];
  const cash = sessionTime(day, "09:30");
  type Raw = Omit<StoryItem, "n" | "text"> & { kind: "sweep" | "break" | "gap" | "turn"; types: LevelType[] };
  const by = new Map<string, Raw>(); let turn: Dir | null = null;
  const add = (kind: Raw["kind"], dir: Dir, i: number, ts: number, type?: LevelType, level: number | null = null, levelFrom: number | null = null) => {
    const k = `${kind}${dir}${i}`, v = by.get(k);
    if (v) { if (type && !v.types.includes(type)) v.types.push(type); } else by.set(k, { kind, dir, i, ts, types: type ? [type] : [], level, levelFrom });
  };
  for (const e of a.events) {
    if (e.ts > at || e.i < d.start || e.i >= d.end) continue;
    if (e.type === "sweep" && OWNER[e.refLabel as LevelType]) add("sweep", e.dir, e.i, e.ts, e.refLabel as LevelType, e.refPrice ?? e.price, e.refT ?? null);
    // Aynı yöndeki ikinci dönüş yeni bir şey söylemez
    if (e.type === "mss" && e.ts > cash && e.dir !== turn) { turn = e.dir; add("turn", e.dir, e.i, e.ts); }
  }
  for (const l of a.levels) {
    if (!OWNER[l.type] || !l.brokenTs || l.brokenTs > at || (l.sweptTs && l.sweptTs <= l.brokenTs)) continue;
    // Kırılma ancak fiyat bir süre dönmeyince kesinleşir; cümle o an görünür ama geçişin olduğu mumu gösterir.
    const up = l.side === "high", past = (p: number) => (up ? p > l.price : p < l.price), i0 = Math.max(d.start, lowerBound(a.bars, l.from));
    let i = lowerBound(a.bars, l.brokenTs) - 1;
    if (i < i0 || i >= d.end) continue;
    while (i > i0 && past(a.bars[i - 1].c)) i--;
    if (i === d.start && d.start > 0 && past(a.bars[i - 1].c)) continue;
    add(i === d.start && past(a.bars[i].o) ? "gap" : "break", up ? "bull" : "bear", i, closeTs(a.bars[i], a.tf), l.type, l.price, l.originT);
  }
  const score = (x: Raw) => (x.kind === "turn" ? 1 : x.ts > cash ? 3 : 2);
  const say = (x: Raw) => {
    if (x.kind === "turn") return `Kısa vadeli yön ${x.dir === "bull" ? "yukarı" : "aşağı"} döndü.`;
    const who = [...new Set(x.types.map((t) => OWNER[t]!))].slice(0, 2).join(" ve ");
    if (x.kind === "sweep") return x.dir === "bear" ? `Fiyat ${who} en yükseğini geçti ama üstünde kalamadı.` : `Fiyat ${who} en düşüğünün altına indi ama geri yükseldi.`;
    if (x.kind === "gap") return x.dir === "bull" ? `Gün ${who} en yükseğinin üstünde başladı.` : `Gün ${who} en düşüğünün altında başladı.`;
    return x.dir === "bull" ? `Fiyat ${who} en yükseğini aştı ve hemen geri dönmedi.` : `Fiyat ${who} en düşüğünün altına indi ve hemen geri dönmedi.`;
  };
  return [...by.values()].sort((p, q) => score(q) - score(p) || q.ts - p.ts).slice(0, max).sort((p, q) => p.ts - q.ts)
    .map((x, k) => ({ n: k + 1, ts: x.ts, i: x.i, dir: x.dir, level: x.level, levelFrom: x.levelFrom, text: say(x) }));
}
