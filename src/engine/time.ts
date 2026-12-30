/** Zaman yardımcıları. Saat farkları IANA veritabanından gelir; elle +7/+8 eklenmez. */
import { getTimezoneOffset, fromZonedTime } from "date-fns-tz";

export const NY = "America/New_York";
export const IST = "Europe/Istanbul";
export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;

const cache = new Map<string, Map<number, number>>();
/** UTC'ye göre fark (ms). Geçişler tam saatte olduğundan saat bazında önbelleğe alınır. */
export function tzOffset(ts: number, tz: string): number {
  let m = cache.get(tz);
  if (!m) cache.set(tz, (m = new Map()));
  const k = Math.floor(ts / HOUR);
  let v = m.get(k);
  if (v === undefined) { v = getTimezoneOffset(tz, new Date(k * HOUR)); m.set(k, v); }
  return v;
}

/** Yerel duvar saatini "UTC'ymiş gibi" ms olarak verir; getUTC* ile okunur. */
export const toLocal = (ts: number, tz: string) => ts + tzOffset(ts, tz);
/** Yerel gece yarısından itibaren dakika. */
export const minuteOfDay = (ts: number, tz = NY) => Math.floor((((toLocal(ts, tz) % DAY) + DAY) % DAY) / MIN);
export const dateKey = (localMs: number) => new Date(localMs).toISOString().slice(0, 10);

/** İşlem günü (CME): ET 18:00'de başlar, ertesi gün 17:00'de biter; bittiği günün adını taşır. */
export const tradingDay = (ts: number) => dateKey(toLocal(ts, NY) + 6 * HOUR);

export const parseHM = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export const addDays = (day: string, n: number) => dateKey(Date.parse(day + "T00:00:00Z") + n * DAY);
/** 0 = Pazar ... 6 = Cumartesi */
export const weekday = (day: string) => new Date(day + "T00:00:00Z").getUTCDay();

/** Verilen takvim gününde yerel saat HH:MM'nin UTC karşılığı. */
export const zonedToUtc = (day: string, hm: string, tz = NY) => fromZonedTime(`${day}T${hm}:00`, tz).getTime();

/** İşlem günü içinde bir ET saatinin UTC anı: 18:00 ve sonrası bir önceki takvim gününe aittir. */
export function sessionTime(day: string, hm: string): number {
  return zonedToUtc(parseHM(hm) >= 18 * 60 ? addDays(day, -1) : day, hm);
}
/** Seans penceresi [başlangıç, bitiş). 20:00-00:00 gibi gece yarısını aşan pencereler desteklenir. */
export function sessionWindow(day: string, w: { start: string; end: string }): [number, number] {
  const a = sessionTime(day, w.start);
  let b = sessionTime(day, w.end);
  if (b <= a) b += DAY;
  return [a, b];
}

export function fmt(ts: number, tz: string, kind: "hm" | "dm" | "dmhm" | "full" = "hm"): string {
  const d = new Date(toLocal(ts, tz));
  const p = (n: number) => String(n).padStart(2, "0");
  const hm = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  const dm = `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]}`;
  return kind === "hm" ? hm : kind === "dm" ? dm : kind === "dmhm" ? `${dm} ${hm}` : `${dm} ${d.getUTCFullYear()} ${hm}`;
}
export const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
export const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
export const fmtDay = (day: string) =>
  `${Number(day.slice(8))} ${AYLAR[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}, ${GUNLER[weekday(day)]}`;

/* ---------- Takvim ---------- */
const nth = (y: number, m: number, wd: number, n: number) => {
  const first = weekday(`${y}-${String(m).padStart(2, "0")}-01`);
  return addDays(`${y}-${String(m).padStart(2, "0")}-01`, ((wd - first + 7) % 7) + (n - 1) * 7);
};
const last = (y: number, m: number, wd: number) => {
  let d = nth(y, m, wd, 4);
  if (addDays(d, 7).slice(5, 7) === d.slice(5, 7)) d = addDays(d, 7);
  return d;
};
function goodFriday(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return addDays(`${y}-${String(mo).padStart(2, "0")}-${String(da).padStart(2, "0")}`, -2);
}
const holidayCache = new Map<number, Set<string>>();
/** NYSE tam kapalı günleri (nakit açılış yok). Olağanüstü kapanışlar dahil değildir. */
export function isHoliday(day: string): boolean {
  const y = Number(day.slice(0, 4));
  let s = holidayCache.get(y);
  if (!s) {
    const obs = (d: string) => (weekday(d) === 6 ? addDays(d, -1) : weekday(d) === 0 ? addDays(d, 1) : d);
    s = new Set([
      weekday(`${y}-01-01`) === 6 ? "" : obs(`${y}-01-01`),
      nth(y, 1, 1, 3), nth(y, 2, 1, 3), goodFriday(y), last(y, 5, 1), obs(`${y}-06-19`), obs(`${y}-07-04`),
      nth(y, 9, 1, 1), nth(y, 11, 4, 4), obs(`${y}-12-25`),
    ]);
    holidayCache.set(y, s);
  }
  return s.has(day);
}
export const isCashDay = (day: string) => weekday(day) >= 1 && weekday(day) <= 5 && !isHoliday(day);

/** Sıradaki 09:30 ET nakit açılışı (UTC ms). */
export function nextCashOpen(now: number): number {
  let day = dateKey(toLocal(now, NY));
  for (let k = 0; k < 12; k++, day = addDays(day, 1)) {
    if (!isCashDay(day)) continue;
    const t = zonedToUtc(day, "09:30");
    if (t > now) return t;
  }
  return NaN;
}

/** NQ kontrat vadesi: Mart/Haziran/Eylül/Aralık ayının üçüncü cuması; roll günü vadeden 8 gün önceki perşembe. */
export function isRollDay(day: string): boolean {
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7));
  return m % 3 === 0 && addDays(nth(y, m, 5, 3), -8) === day;
}
