import type { OpenRow } from "./openstats";

export interface Frac { k: number; n: number }
export interface OpenSummary {
  days: number; moved: Frac; swept: Frac; reversedOfSwept: Frac; reversedOfMoved: Frac; extremeOfReversed: Frac;
  /** Süpürme olan / olmayan günlerde 11:00 fiyatı ilk hareketin ters tarafında mı */
  oppSwept: Frac; oppNotSwept: Frac; mss: Frac; displacement: Frac; openCross: Frac; mfe: number | null; mae: number | null;
}
const frac = <T,>(xs: T[], f: (x: T) => boolean): Frac => ({ k: xs.filter(f).length, n: xs.length });
export const median = (x: number[]) => { if (!x.length) return null; const s = [...x].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Tek referansa ait gün satırlarını özetler. Referansı o gün olmayan günler sayılmaz. */
export function summarize(all: OpenRow[]): OpenSummary {
  const rows = all.filter((r) => r.refHigh !== null), moved = rows.filter((r) => r.firstDir), sw = moved.filter((r) => r.sweepTs), rev = sw.filter((r) => r.reversal);
  const opp = (r: OpenRow) => (r.firstDir === "UP" ? r.p1100! < r.open930 : r.p1100! > r.open930), has = (r: OpenRow) => r.p1100 !== null;
  return {
    days: rows.length, moved: frac(rows, (r) => !!r.firstDir), swept: frac(moved, (r) => !!r.sweepTs), reversedOfSwept: frac(sw, (r) => r.reversal), reversedOfMoved: frac(moved, (r) => r.reversal),
    extremeOfReversed: frac(rev, (r) => !!r.extremeIsDayExtreme), oppSwept: frac(sw.filter(has), opp), oppNotSwept: frac(moved.filter((r) => !r.sweepTs && has(r)), opp),
    mss: frac(sw, (r) => r.mss), displacement: frac(sw, (r) => r.displacement), openCross: frac(sw, (r) => r.openCross),
    mfe: median(rev.map((r) => r.mfe!)), mae: median(rev.map((r) => r.mae!)),
  };
}
