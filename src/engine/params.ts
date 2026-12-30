/**
 * TEK PARAMETRE DOSYASI. Tespit motorunun kullandığı her eşik burada tanımlıdır;
 * varsayılanlar docs/brief.md Bölüm 2-6 ve 10'daki kararlardır.
 */
import { z } from "zod";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const win = z.object({ start: hhmm, end: hhmm, on: z.boolean().default(true) });
export type Win = z.infer<typeof win>;

export const REF_SETS = ["on", "r915", "pm", "pd", "asia", "london"] as const;
export type RefSet = (typeof REF_SETS)[number];
export const REF_SET_LABEL: Record<RefSet, string> = {
  on: "Gece (Globex) yüksek/düşük", r915: "09:15–09:30 aralığı", pm: "Pre-market 08:00–09:30",
  pd: "Önceki gün (PDH/PDL)", asia: "Asya yüksek/düşük", london: "Londra yüksek/düşük",
};

export const SESSION_KEYS = ["asia", "london", "nyam", "sbam", "lunch", "pm", "sbpm"] as const;
export type SessionKey = (typeof SESSION_KEYS)[number];
export const SESSION_LABEL: Record<SessionKey, string> = {
  asia: "Asya seansı", london: "Londra killzone", nyam: "NY AM killzone", sbam: "AM Silver Bullet",
  lunch: "NY öğle", pm: "NY PM seansı", sbpm: "PM Silver Bullet",
};
/** Kaynakların ayrıştığı pencereler için hazır tanımlar. */
export const SESSION_PRESETS: Partial<Record<SessionKey, [string, string][]>> = {
  nyam: [["07:00", "10:00"], ["08:30", "11:00"]],
  lunch: [["11:30", "13:00"], ["12:00", "13:00"]],
};

const num = (d: number, min: number, max: number) => z.number().min(min).max(max).default(d);
const int = (d: number, min: number, max: number) => z.number().int().min(min).max(max).default(d);

export const paramsSchema = z.object({
  sessions: z.object({
    asia: win.default({ start: "20:00", end: "00:00", on: true }),
    london: win.default({ start: "02:00", end: "05:00", on: true }),
    nyam: win.default({ start: "07:00", end: "10:00", on: true }),
    sbam: win.default({ start: "10:00", end: "11:00", on: false }),
    lunch: win.default({ start: "11:30", end: "13:00", on: true }),
    pm: win.default({ start: "13:30", end: "16:00", on: true }),
    sbpm: win.default({ start: "14:00", end: "15:00", on: false }),
  }).prefault({}),
  premarketStart: hhmm.default("08:00"),

  swingN: int(1, 1, 5),
  swingAllowEqual: z.boolean().default(false),
  oldSwingN: int(10, 3, 50),
  oldMaxHours: num(24, 1, 240),

  sweepMode: z.enum(["wick", "return"]).default("wick"),
  sweepReturnBars: int(5, 1, 60),
  sweepMaxBeyondBars: int(30, 1, 240),
  eqTolTicks: num(4, 0, 40),
  eqTolAtr: num(0.05, 0, 1),
  eqMaxBars: int(120, 5, 1000),
  eqSwingN: int(3, 1, 10),

  atrPeriod: int(14, 2, 100),
  dispK: num(1.5, 0.5, 5),
  dispBody: num(0.6, 0.1, 1),

  breakType: z.enum(["close", "wick"]).default("close"),
  mssLookback: int(30, 3, 300),
  mssNeedDisplacement: z.boolean().default(false),
  mssNeedFvg: z.boolean().default(false),
  cisdNeedSweep: z.boolean().default(true),

  fvgMinTicks: num(4, 0, 200),
  fvgMinAtr: num(0.1, 0, 3),
  viMinTicks: num(4, 1, 200),
  zoneMaxBars: int(2000, 50, 20000),
  obZone: z.enum(["full", "body"]).default("full"),
  obNeed: z.enum(["either", "fvg", "break", "both"]).default("either"),
  obLookback: int(10, 1, 50),
  obBreakBars: int(3, 0, 30),
  bprMaxBars: int(60, 3, 500),
  rejWickRatio: num(0.5, 0.2, 0.95),
  rejMinAtr: num(0.8, 0, 5),
  voidMinBars: int(3, 2, 20),
  voidMinAtr: num(4, 1, 20),

  smtPeer: z.enum(["ES", "YM"]).default("ES"),
  smtSwingN: int(5, 1, 30),
  smtMaxBars: int(120, 5, 1000),

  rangeMode: z.enum(["swing", "day", "prevDay", "overnight", "manual"]).default("swing"),
  rangeSwingN: int(15, 3, 100),
  manualLow: z.number().nullable().default(null),
  manualHigh: z.number().nullable().default(null),

  judas: z.object({
    ref: z.enum(REF_SETS).default("on"),
    windowMin: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30),
    firstMove: z.enum(["atr", "points"]).default("atr"),
    firstMoveAtr: num(0.15, 0.01, 2),
    firstMovePoints: num(20, 1, 1000),
    confirmMin: int(30, 1, 240),
    confirmBy: z.array(z.enum(["mss", "displacement", "openCross"])).min(1).default(["mss", "openCross"]),
    confirmMode: z.enum(["any", "all"]).default("any"),
  }).prefault({}),

  scanReturnMin: int(60, 1, 600),
  horizonMin: int(120, 5, 600),
  targetPoints: num(40, 1, 1000),
  zoneStatHours: num(4, 0.25, 72),
  reactPoints: num(20, 1, 1000),
});
export type Params = z.infer<typeof paramsSchema>;
export const DEFAULT_PARAMS: Params = paramsSchema.parse({});

/** İstatistiğin hangi parametrelerle hesaplandığını tanımlayan kısa özet (FNV-1a). */
/** Hesap kuralları değişince artır: önbellekteki eski istatistikler yeniden hesaplanır. */
const ENGINE_VERSION = 2;
export function paramsHash(p: unknown): string {
  const s = ENGINE_VERSION + JSON.stringify(p);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
