import type { Bar } from "@/engine/types";
import { MIN } from "@/engine/time";
import { fromZonedTime } from "date-fns-tz";

export interface Mapping { date: number; time: number | null; open: number; high: number; low: number; close: number; volume: number | null }
export interface CsvTable { header: string[] | null; rows: string[][]; delimiter: string }

export function parseCsv(text: string): CsvTable {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const first = lines[0] ?? "";
  const delimiter = [";", "\t", ","].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const split = (l: string) => l.split(delimiter).map((x) => x.trim().replace(/^"|"$/g, ""));
  const h = split(first), isHeader = h.filter((x) => /[a-z]{2,}/i.test(x) && isNaN(Date.parse(x))).length >= 2;
  return { header: isHeader ? h : null, rows: lines.slice(isHeader ? 1 : 0).map(split), delimiter };
}

/** Sütun adlarından (Databento, FirstRate, TradingView, MetaTrader) ya da sıradan eşleme önerir. */
export function guessMapping(t: CsvTable): Mapping {
  const n = t.rows[0]?.length ?? 0;
  if (t.header) {
    const h = t.header.map((x) => x.toLowerCase().replace(/[<>]/g, ""));
    const f = (...k: string[]) => { for (const x of k) { const i = h.findIndex((y) => y === x); if (i >= 0) return i; } return h.findIndex((y) => k.some((x) => y.startsWith(x))); };
    const date = f("ts_event", "timestamp", "datetime", "date", "time"), time = h.findIndex((y, i) => i !== date && y === "time");
    const v = f("volume", "vol", "tickvol");
    return { date: Math.max(0, date), time: time >= 0 ? time : null, open: f("open"), high: f("high"), low: f("low"), close: f("close"), volume: v >= 0 ? v : null };
  }
  const sep = n >= 6 && /^\d{1,2}:\d\d/.test(t.rows[0]?.[1] ?? ""), o = sep ? 2 : 1;
  return { date: 0, time: sep ? 1 : null, open: o, high: o + 1, low: o + 2, close: o + 3, volume: n > o + 4 ? o + 4 : null };
}

/** Zaman damgasını UTC ms'ye çevirir. Metinde açık bir fark/Z varsa o geçerlidir; yoksa seçilen saat dilimi. */
export function parseTime(raw: string, tz: string, dayFirst = false): number {
  const s = raw.trim();
  if (/^\d{10}(\.\d+)?$/.test(s)) return Math.floor(Number(s)) * 1000;
  if (/^\d{13}$/.test(s)) return Number(s);
  if (/^\d{16,19}$/.test(s)) return Number(s.slice(0, 13));
  if (/\d(Z|[+-]\d\d:?\d\d)$/.test(s) && /T|\s/.test(s)) return Date.parse(s.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1"));
  let m = s.match(/^(\d{4})[-./]?(\d\d)[-./]?(\d\d)[T\s]+(\d{1,2}):?(\d\d):?(\d\d)?/);
  let y, mo, d, h, mi;
  if (m) [, y, mo, d, h, mi] = m;
  else {
    m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})[T\s]+(\d{1,2}):(\d\d)/);
    if (!m) return NaN;
    [, mo, d, y, h, mi] = m;
    if (dayFirst || Number(mo) > 12) [mo, d] = [d, mo];
  }
  const p = (x: string) => x.padStart(2, "0");
  return fromZonedTime(`${y}-${p(mo)}-${p(d)}T${p(h)}:${p(mi)}:00`, tz).getTime();
}

export interface Converted { bars: Bar[]; bad: number; tfMin: number; dupes: number }
/** Eşlemeyi uygular; bozuk satırları atar ve sayar, sıralar, tekrarları birleştirir. closeStamped: damga kapanış anıysa. */
export function convert(t: CsvTable, m: Mapping, tz: string, o: { dayFirst?: boolean; closeStamped?: boolean } = {}): Converted {
  const map = new Map<number, Bar>(); let bad = 0, dupes = 0;
  // Ondalık virgül yalnızca ayraç virgül değilken mümkündür
  const num = (x?: string) => (x === undefined || x === "" ? NaN : Number(t.delimiter === "," ? x : x.replace(",", ".")));
  for (const r of t.rows) {
    const ts = parseTime(m.time !== null ? `${r[m.date]} ${r[m.time]}` : r[m.date] ?? "", tz, o.dayFirst);
    const b = { t: ts, o: num(r[m.open]), h: num(r[m.high]), l: num(r[m.low]), c: num(r[m.close]), v: m.volume !== null ? num(r[m.volume]) || 0 : 0 };
    if (!isValidBar(b)) { bad++; continue; }
    if (map.has(ts)) dupes++;
    map.set(ts, b);
  }
  const bars = [...map.values()].sort((a, b) => a.t - b.t), diff = new Map<number, number>();
  for (let i = 1; i < Math.min(bars.length, 5000); i++) { const x = (bars[i].t - bars[i - 1].t) / MIN; diff.set(x, (diff.get(x) ?? 0) + 1); }
  const tfMin = [...diff].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return { bars: o.closeStamped ? bars.map((b) => ({ ...b, t: b.t - tfMin * MIN })) : bars, bad, tfMin, dupes };
}
export const isValidBar = (b: Bar) =>
  [b.t, b.o, b.h, b.l, b.c, b.v].every(Number.isFinite) && b.t % MIN === 0 && b.l > 0 && b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c);
