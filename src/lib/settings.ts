import { z } from "zod";
import { paramsSchema } from "@/engine/params";

export const SOURCES = ["yahoo", "sample", "csv", "databento", "oanda"] as const;
export type Source = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<Source, string> = {
  yahoo: "Yahoo Finance", sample: "Örnek veri (sentetik)", csv: "CSV", databento: "Databento", oanda: "OANDA",
};
export const INSTRUMENTS = ["NQ", "NAS100"] as const;
export type Inst = (typeof INSTRUMENTS)[number];
export type AnyInst = Inst | "ES" | "YM";
export const INST_LABEL: Record<Inst, string> = { NQ: "NQ vadeli", NAS100: "NAS100" };
export const TICK: Record<AnyInst, number> = { NQ: 0.25, NAS100: 0.1, ES: 0.25, YM: 1 };

export const LAYERS = ["sessions", "levels", "swings", "structure", "mss", "sweeps", "displacement", "fvg", "ob", "breaker", "other", "range", "ote", "smt", "cisd", "htf", "gaps"] as const;
export type Layer = (typeof LAYERS)[number];
export const LAYER_LABEL: Record<Layer, string> = {
  sessions: "Seans arka planları", levels: "Seviyeler", swings: "Swing etiketleri", structure: "BOS / CHoCH", mss: "MSS", sweeps: "Süpürmeler",
  displacement: "Displacement mumları", fvg: "FVG / IFVG / BPR", ob: "Order Block", breaker: "Breaker / Mitigation", other: "Diğer PD array'ler",
  range: "Premium / discount", ote: "OTE", smt: "SMT", cisd: "CISD", htf: "Üst zaman dilimi bölgeleri", gaps: "Eksik mum ve roll işaretleri",
};

export const settingsSchema = z.object({
  tz: z.enum(["ist", "ny"]).default("ist"),
  theme: z.enum(["dark", "light", "system"]).default("light"),
  /** Sitenin tamamı: "basic" az sayfa ve tek grafikle açılır, "detailed" bütün sayfaları ve araçları gösterir */
  mode: z.enum(["basic", "detailed"]).default("basic"),
  /** Basit görünümde fiyatın çizimi */
  basicChart: z.enum(["line", "candles"]).default("line"),
  /** Grafik: sade görünüm yalnızca en yakın seviye ve bölgeleri çizer, ayrıntılı görünüm seçilen katmanları */
  view: z.enum(["simple", "full"]).default("simple"),
  candles: z.enum(["neutral", "classic"]).default("classic"),
  source: z.object({ NQ: z.enum(SOURCES).default("yahoo"), NAS100: z.enum(SOURCES).default("yahoo") }).prefault({}),
  layers: z.array(z.enum(LAYERS)).default(["sessions", "levels", "mss", "sweeps", "displacement", "fvg", "ob", "smt", "gaps"]),
  freshOnly: z.boolean().default(false),
  alerts: z.object({
    browser: z.boolean().default(true), telegram: z.boolean().default(false),
    sweep: z.boolean().default(true), mss: z.boolean().default(true), htfFvg: z.boolean().default(true), smt: z.boolean().default(true),
  }).prefault({}),
  /** Haber günleri: "2026-12-10" -> "CPI" */
  newsDays: z.record(z.string().regex(/^\d{4}-\d\d-\d\d$/), z.string().max(60)).default({}),
  params: paramsSchema.prefault({}),
});
export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});
/** Grafik işaretindeki notun en uzun hali. */
export const MARK_NOTE = 60;
/** Tarayıcı çubuğunun rengi (açık, koyu); globals.css içindeki --bg ile aynı. */
export const THEME_COLOR = ["#f6f7f9", "#15181d"] as const;
