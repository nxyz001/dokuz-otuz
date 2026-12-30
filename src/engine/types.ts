/** Motorun ortak tipleri. Tüm zaman damgaları UTC milisaniyedir. */

/** t = mumun AÇILIŞ anı (UTC ms). Mum t + tfMs anında kapanır ve ancak o zaman bilinir. */
export interface Bar { t: number; o: number; h: number; l: number; c: number; v: number }

export const TFS = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type TF = (typeof TFS)[number];
export const TF_MS: Record<TF, number> = {
  "1m": 60_000, "5m": 300_000, "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000,
};

export type Dir = "bull" | "bear";

export interface Swing {
  kind: "high" | "low";
  i: number; t: number; price: number;
  /** Swing ancak n mum sonra teyit edilir: teyit eden mumun indeksi ve kapanış anı. */
  confirmIdx: number; ts: number;
  label: "HH" | "HL" | "LH" | "LL" | "H" | "L";
  /** Orta vadeli (ITH/ITL) sayıldığı an; yoksa undefined. */
  intermediateTs?: number;
}

export type LevelType =
  | "PDH" | "PDL" | "PWH" | "PWL" | "ASIA_H" | "ASIA_L" | "LON_H" | "LON_L" | "ON_H" | "ON_L"
  | "PM_H" | "PM_L" | "R915_H" | "R915_L" | "MIDNIGHT" | "OPEN_830" | "OPEN_930"
  | "EQH" | "EQL" | "OLD_H" | "OLD_L";

export interface Level {
  id: string; type: LevelType; side: "high" | "low" | "open";
  price: number; day: string;
  /** Seviyenin bilindiği an ve geçerliliğinin bittiği an. */
  from: number; to: number;
  /** Seviyeyi oluşturan mumun açılışı (çizim başlangıcı). */
  originT: number;
  sweptTs?: number; brokenTs?: number;
}

export type EventType = "sweep" | "bos" | "choch" | "mss" | "cisd" | "displacement" | "smt" | "judas";

export interface EngineEvent {
  id: string; type: EventType; dir: Dir;
  /** Olayın bilindiği an (mum kapanışı). */
  ts: number;
  /** Olay mumunun indeksi ve açılışı. */
  i: number; t: number; price: number;
  refT?: number; refPrice?: number; refLabel?: string; refId?: string;
  meta?: {
    ticks?: number; minutes?: number; extreme?: number; extremeT?: number;
    displacement?: boolean; fvg?: boolean; smt?: boolean; sweepId?: string; peer?: string; turtle?: boolean;
  };
}

export type ZoneType =
  | "fvg" | "ifvg" | "bpr" | "vi" | "ob" | "breaker" | "mitigation" | "rejection" | "propulsion" | "void"
  | "ndog" | "nwog";

export interface Zone {
  id: string; type: ZoneType; dir: Dir; tf: TF;
  top: number; bottom: number; mid: number;
  /** Bölgenin başladığı mumun açılışı (çizim) ve bölgenin teyit edildiği an. */
  t: number; ts: number; confirmIdx: number;
  tappedTs?: number; midTs?: number; filledTs?: number; invalidatedTs?: number;
  srcId?: string;
}
export type ZoneState = "fresh" | "tapped" | "mitigated" | "filled" | "invalidated";

export interface DealingRange {
  low: number; high: number; dir: Dir; fromT: number; toT: number; source: string;
}

export interface Analysis {
  tf: TF; bars: Bar[]; atr: number[]; displacement: Int8Array;
  swings: Swing[]; bigSwings: Swing[]; levels: Level[]; events: EngineEvent[]; zones: Zone[];
}
