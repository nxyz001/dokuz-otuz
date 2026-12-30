import { Analysis, Bar, TF } from "./types";
import { Params } from "./params";
import { atrSeries } from "./bars";
import { findDisplacement, findSwings } from "./swings";
import { DayCtx, buildDays, equalLevels, oldLevels, sessionLevels, sweepLevels } from "./levels";
import { findCisd, findMss, findSmt, findStructure } from "./structure";
import { buildZones } from "./zones";
import { closeTs } from "./bars";

export interface FullAnalysis extends Analysis { days: DayCtx[]; rangeSwings: Analysis["swings"] }

/**
 * Bütün tespitleri tek geçişte üretir. Her olay ve bölge "ts" (bilindiği an) taşır. Bu yüzden replay ve
 * istatistik, tam analizi ts <= şimdi ile süzerek geleceği görmeden çalışır; engine.test.ts bunu
 * verinin her önekinde yeniden hesaplayarak doğrular.
 */
export function analyze(bars: Bar[], tf: TF, tick: number, p: Params, peer?: { name: string; bars: Bar[] } | null): FullAnalysis {
  const atr = atrSeries(bars, p.atrPeriod);
  const displacement = findDisplacement(bars, atr, p.dispK, p.dispBody);
  const swings = findSwings(bars, tf, p.swingN, p.swingAllowEqual);
  const bigSwings = findSwings(bars, tf, p.oldSwingN);
  const rangeSwings = findSwings(bars, tf, p.rangeSwingN);
  const days = buildDays(bars, tf, p);
  const levels = [
    ...sessionLevels(days, tf),
    ...equalLevels(bars, findSwings(bars, tf, p.eqSwingN), atr, tick, p),
    ...oldLevels(bigSwings, p),
  ];
  const sweeps = sweepLevels(bars, levels, tf, tick, p);
  const structure = findStructure(bars, swings, displacement, tf, p);
  const smt = peer?.bars.length
    ? findSmt(bars, findSwings(bars, tf, p.smtSwingN), sweeps, levels,
        { name: peer.name, bars: peer.bars, levels: sessionLevels(buildDays(peer.bars, tf, p), tf) }, tf, p)
    : [];
  const mss = findMss(bars, swings, sweeps, displacement, tf, p);
  const cisd = findCisd(bars, sweeps, tf, p);
  const zones = buildZones(bars, atr, displacement, swings, structure, days, tf, tick, p);
  const disp = [];
  for (let i = 0; i < bars.length; i++) if (displacement[i])
    disp.push({ id: `disp-${bars[i].t}`, type: "displacement" as const, dir: displacement[i] > 0 ? "bull" as const : "bear" as const, ts: closeTs(bars[i], tf), i, t: bars[i].t, price: bars[i].c });
  const events = [...sweeps, ...structure, ...mss, ...cisd, ...smt, ...disp].sort((a, b) => a.ts - b.ts);
  return { tf, bars, atr, displacement, swings, bigSwings, rangeSwings, levels, events, zones, days };
}
