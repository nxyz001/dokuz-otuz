import { Bar, Dir, TF, TF_MS, Zone, ZoneType } from "./types";
import { Params } from "./params";
import { FullAnalysis } from "./analyze";
import { closeTs, lowerBound } from "./bars";
import { HOUR, MIN } from "./time";

export interface ReversalRow {
  id: string; dir: Dir; sweepTs: number; level: string; levelPrice: number; excessTicks: number;
  mssTs: number; mssPrice: number; displacement: boolean; smt: boolean; cisd: boolean; turtle: boolean;
  fvgTop: number | null; fvgBottom: number | null; fvgTs: number | null; tapTs: number | null;
  extreme: number; mfe: number; mae: number; risk: number;
  /** Ölçüm penceresi verinin içinde tamamlandı mı */
  complete: boolean; hitTarget: boolean;
}

/**
 * KURAL (Brief 5): Reversal dizisi = süpürme -> MSS -> hareketin bıraktığı FVG'ye dönüş.
 * MFE/MAE, FVG'ye dönüş olduysa dönüş mumunun, olmadıysa MSS mumunun kapanışından itibaren
 * horizonMin boyunca ölçülür.
 */
export function scanReversals(a: FullAnalysis, tick: number, p: Params): ReversalRow[] {
  const { bars, tf, events, zones } = a, ms = TF_MS[tf];
  const sweeps = new Map(events.filter((e) => e.type === "sweep").map((e) => [e.id, e]));
  const smt = events.filter((e) => e.type === "smt"), cisd = events.filter((e) => e.type === "cisd");
  const fvgs = zones.filter((z) => z.type === "fvg");
  return events.filter((e) => e.type === "mss").map((m) => {
    const s = sweeps.get(m.meta!.sweepId!)!, up = m.dir === "bull";
    const f = fvgs.filter((z) => z.dir === m.dir && z.confirmIdx > s.i && z.confirmIdx <= m.i + 1).at(-1) ?? null;
    let tap = -1;
    if (f) for (let i = Math.max(f.confirmIdx, m.i) + 1; i < bars.length && bars[i].t - bars[m.i].t <= p.scanReturnMin * MIN; i++) {
      if (up ? bars[i].l <= f.top : bars[i].h >= f.bottom) { tap = i; break; }
    }
    const from = tap >= 0 ? tap : m.i, px = bars[from].c, until = bars[from].t + p.horizonMin * MIN;
    let mfe = 0, mae = 0, i = from + 1;
    for (; i < bars.length && bars[i].t <= until; i++) {
      mfe = Math.max(mfe, up ? bars[i].h - px : px - bars[i].l);
      mae = Math.max(mae, up ? px - bars[i].l : bars[i].h - px);
    }
    const between = (x: { dir: Dir; ts: number }) => x.dir === m.dir && x.ts >= s.ts - 10 * ms && x.ts <= m.ts;
    return {
      id: m.id, dir: m.dir, sweepTs: s.ts, level: s.refLabel!, levelPrice: s.price, excessTicks: s.meta!.ticks!,
      mssTs: m.ts, mssPrice: m.price, displacement: !!m.meta!.displacement, smt: !!s.meta!.smt || smt.some(between), cisd: cisd.some(between),
      turtle: !!s.meta!.turtle, fvgTop: f?.top ?? null, fvgBottom: f?.bottom ?? null, fvgTs: f?.ts ?? null, tapTs: tap >= 0 ? closeTs(bars[tap], tf) : null,
      extreme: s.meta!.extreme!, mfe, mae, risk: Math.max(tick, Math.abs(px - s.meta!.extreme!)), complete: i < bars.length, hitTarget: mfe >= p.targetPoints,
    };
  });
}

export interface ZoneStat {
  type: ZoneType; tf: TF; n: number; tapped: number; mid: number; filled: number;
  /** Ortaya dokunan ve tepki penceresi tamamlanan bölgeler / X puan tepki verenler */
  reactN: number; reacted: number;
}
/**
 * KURAL (Brief 6): X saat içinde dokunma / CE / dolma oranları ve orta noktaya dokunduktan sonra,
 * bölge kapanışla bozulmadan önce X puan geri dönüş oranı. Süresi dolmadan veri biten bölgeler sayılmaz.
 */
export function zoneStats(zones: Zone[], bars: Bar[], tf: TF, p: Params): ZoneStat[] {
  const m = new Map<ZoneType, ZoneStat>(), lim = p.zoneStatHours * HOUR;
  if (!bars.length) return [];
  const last = closeTs(bars[bars.length - 1], tf);
  for (const z of zones) {
    if (z.ts + lim > last) continue;
    let s = m.get(z.type);
    if (!s) m.set(z.type, (s = { type: z.type, tf, n: 0, tapped: 0, mid: 0, filled: 0, reactN: 0, reacted: 0 }));
    const within = (t?: number) => !!t && t - z.ts <= lim;
    s.n++;
    if (within(z.tappedTs)) s.tapped++;
    if (within(z.filledTs)) s.filled++;
    if (!within(z.midTs)) continue;
    s.mid++;
    if (z.midTs! + p.horizonMin * MIN > last) continue;
    s.reactN++;
    const up = z.dir === "bull";
    // Dokunan mumun içindeki sıra bilinemez; ölçüm sonraki mumdan başlar.
    if (z.invalidatedTs && z.invalidatedTs <= z.midTs!) continue;
    for (let i = lowerBound(bars, z.midTs!); i < bars.length && bars[i].t < z.midTs! + p.horizonMin * MIN; i++) {
      if (up ? bars[i].h - z.mid >= p.reactPoints : z.mid - bars[i].l >= p.reactPoints) { s.reacted++; break; }
      if (up ? bars[i].c < z.bottom : bars[i].c > z.top) break;
    }
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
