import { Bar, Dir, TF, TF_MS } from "./types";
import { Params, REF_SETS, RefSet } from "./params";
import { atrSeries, closeTs, lowerBound } from "./bars";
import { findDisplacement, findSwings } from "./swings";
import { DayCtx, buildDays, refOf, scanSweep } from "./levels";
import { mssAfterSweep } from "./structure";
import { MIN, isCashDay, isRollDay, sessionTime, weekday } from "./time";

export interface OpenRow {
  day: string; ref: RefSet; weekday: number; roll: boolean; complete: boolean;
  open930: number; gap: number | null; threshold: number;
  refHigh: number | null; refLow: number | null;
  firstDir: "UP" | "DOWN" | null; firstTs: number | null;
  sweptPrice: number | null; sweepTs: number | null; sweepExcess: number | null;
  /** Dönüş teyidi: parametrelerde seçilen koşullara göre */
  reversal: boolean; reversalTs: number | null;
  mss: boolean; displacement: boolean; openCross: boolean;
  p1030: number | null; p1100: number | null; p1600: number | null;
  hodTs: number | null; lodTs: number | null; hodDayTs: number | null; lodDayTs: number | null;
  extreme: number | null; extremeIsDayExtreme: boolean | null;
  mfe: number | null; mae: number | null;
}

/** Son 14 işlem gününün (bugün hariç) ortalama gerçek aralığı; 5 günden az geçmiş varsa null. */
function dailyAtr(days: DayCtx[], k: number): number | null {
  let s = 0, n = 0;
  for (let i = k - 1; i >= 0 && n < 14; i--) {
    if (days[i].partial) continue;
    const pc = days[i].prev?.cashClose;
    s += pc ? Math.max(days[i].h, pc) - Math.min(days[i].l, pc) : days[i].h - days[i].l; n++;
  }
  return n >= 5 ? s / n : null;
}

/**
 * KURAL (Brief 4): 9:30 manipülasyonu. Her işlem günü ve her referans için:
 * 1) ilk hareket: fiyat 09:30 açılışından eşik kadar uzaklaşır; 2) aynı yönde referans süpürülür;
 * 3) N dakika içinde ters yönde teyit (MSS / displacement / açılışın öbür tarafında kapanış);
 * 4) 10:30, 11:00, 16:00 fiyatları, HOD/LOD saati, MFE/MAE. Teyitler yalnızca kapanmış mumlardan gelir.
 */
export function openStats(bars: Bar[], tf: TF, p: Params, refs: readonly RefSet[] = REF_SETS): OpenRow[] {
  const J = p.judas, ms = TF_MS[tf], days = buildDays(bars, tf, p), out: OpenRow[] = [];
  days.forEach((d, k) => {
    if (!isCashDay(d.day) || !d.open930) return;
    const cash = sessionTime(d.day, "09:30"), end16 = sessionTime(d.day, "16:00");
    const i0 = lowerBound(bars, cash), iEnd = lowerBound(bars, end16);
    // Tek günlük dilim: önceki 200 mum ATR ve swing geçmişi içindir.
    const off = Math.max(0, i0 - 200), seg = bars.slice(off, d.end), z = i0 - off, e16 = iEnd - off;
    const swings = findSwings(seg, tf, p.swingN, p.swingAllowEqual);
    const disp = findDisplacement(seg, atrSeries(seg, p.atrPeriod), p.dispK, p.dispBody);
    const open = d.open930.o;
    const winEnd = lowerBound(seg, cash + J.windowMin * MIN);
    const a = J.firstMove === "atr" ? dailyAtr(days, k) : null;
    const threshold = a ? a * J.firstMoveAtr : J.firstMovePoints;

    let firstDir: OpenRow["firstDir"] = null, firstTs: number | null = null;
    for (let i = z; i < winEnd && !firstDir; i++) {
      const u = seg[i].h - open >= threshold, dn = open - seg[i].l >= threshold;
      if (u || dn) { firstDir = u && dn ? (seg[i].c >= open ? "UP" : "DOWN") : u ? "UP" : "DOWN"; firstTs = closeTs(seg[i], tf); }
    }
    let hod = z, lod = z;
    for (let i = z; i < e16; i++) { if (seg[i].h > seg[hod].h) hod = i; if (seg[i].l < seg[lod].l) lod = i; }
    const priceAt = (hm: string) => {
      const t = sessionTime(d.day, hm), i = lowerBound(seg, t) - 1;
      // Fiyat, o andan önce kapanan son mumdan alınır; 15 dakikadan eski ise yok sayılır.
      return i >= z && t - seg[i].t <= Math.max(15 * MIN, ms) ? seg[i].c : null;
    };
    const lastClose = e16 > z ? seg[e16 - 1].c : null;
    const complete = k < days.length - 1 || bars[bars.length - 1].t >= end16 - ms;
    const base = {
      day: d.day, weekday: weekday(d.day), roll: isRollDay(d.day), complete, open930: open,
      gap: d.prev?.cashClose != null ? open - d.prev.cashClose : null, threshold, firstDir, firstTs,
      p1030: priceAt("10:30"), p1100: priceAt("11:00"), p1600: lastClose,
      hodTs: e16 > z ? seg[hod].t : null, lodTs: e16 > z ? seg[lod].t : null, hodDayTs: d.hT, lodDayTs: d.lT,
    };
    for (const ref of refs) {
      const r = refOf(d, ref);
      const row: OpenRow = {
        ...base, ref, refHigh: r?.h ?? null, refLow: r?.l ?? null, sweptPrice: null, sweepTs: null, sweepExcess: null,
        reversal: false, reversalTs: null, mss: false, displacement: false, openCross: false, extreme: null, extremeIsDayExtreme: null, mfe: null, mae: null,
      };
      out.push(row);
      if (!r || !firstDir) continue;
      const up = firstDir === "UP", level = up ? r.h : r.l;
      if (up ? level <= open : level >= open) continue;
      const { hit } = scanSweep(seg, level, up ? "high" : "low", z, winEnd, p);
      if (!hit) continue;
      const dir: Dir = up ? "bear" : "bull", s = hit.idx;
      row.sweptPrice = level; row.sweepTs = closeTs(seg[s], tf); row.sweepExcess = Math.abs(hit.extreme - level);

      const maxBars = Math.floor((J.confirmMin * MIN) / ms);
      const m = mssAfterSweep(seg, swings, disp, s, hit.extreme, dir, maxBars, p);
      let di = -1, oi = -1;
      for (let i = s; i <= s + maxBars && i < seg.length; i++) {
        if (di < 0 && i > s && disp[i] === (up ? -1 : 1)) di = i;
        if (oi < 0 && (up ? seg[i].c < open : seg[i].c > open)) oi = i;
      }
      row.mss = !!m; row.displacement = di >= 0; row.openCross = oi >= 0;
      const idx = J.confirmBy.map((c) => (c === "mss" ? m?.confirm ?? -1 : c === "displacement" ? di : oi));
      const conf = J.confirmMode === "all" ? (idx.every((x) => x >= 0) ? Math.max(...idx) : -1) : Math.min(...idx.filter((x) => x >= 0), Infinity);
      const ok = conf >= 0 && isFinite(conf);
      const till = ok ? conf : winEnd - 1;
      let ext = up ? -Infinity : Infinity;
      for (let i = z; i <= till && i < seg.length; i++) ext = up ? Math.max(ext, seg[i].h) : Math.min(ext, seg[i].l);
      row.extreme = ext;
      row.extremeIsDayExtreme = up ? ext >= seg[hod].h : ext <= seg[lod].l;
      if (!ok) continue;
      row.reversal = true; row.reversalTs = closeTs(seg[conf], tf);
      const px = seg[conf].c;
      let fav = 0, adv = 0;
      for (let i = conf + 1; i < e16; i++) {
        fav = Math.max(fav, up ? px - seg[i].l : seg[i].h - px);
        adv = Math.max(adv, up ? seg[i].h - px : px - seg[i].l);
      }
      row.mfe = fav; row.mae = adv;
    }
  });
  return out;
}
