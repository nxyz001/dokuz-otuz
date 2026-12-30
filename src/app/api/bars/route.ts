import { z } from "zod";
import { TFS, TF, TF_MS } from "@/engine/types";
import { DAY, sessionTime } from "@/engine/time";
import { getSettings, lastTs, loadBars, refresh, resolveSource } from "@/data/service";
import { SOURCES, TICK } from "@/lib/settings";
import { guard, json, q } from "../util";

/** Zaman dilimine göre varsayılan geçmiş (takvim günü) */
const BACK: Record<TF, number> = { "1m": 15, "5m": 35, "15m": 60, "1h": 200, "4h": 500, "1d": 740 };
const schema = z.object({
  inst: z.enum(["NQ", "NAS100", "ES", "YM"]), tf: z.enum(TFS), end: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(),
  source: z.enum(SOURCES).optional(), days: z.coerce.number().int().min(1).max(4000).optional(),
});
export const GET = guard(async (r: Request) => {
  const p = schema.parse(q(r)), s = await getSettings();
  let info;
  if (p.inst === "NQ" || p.inst === "NAS100") info = await resolveSource(p.inst, s, !p.end);
  else {
    const source = p.source ?? "sample";
    const err = source === "yahoo" ? await refresh(p.inst) : undefined;
    info = { source, wanted: source, note: err ?? null, label: "" };
  }
  const dataEnd = info.source === "sample" ? Date.now() : ((await lastTs(p.inst, info.source, "1m")) ?? Date.now()) + 60_000;
  const to = p.end ? sessionTime(p.end, "17:00") + 60_000 : Math.max(dataEnd, 0) + TF_MS[p.tf];
  const bars = await loadBars(p.inst, info.source, p.tf, to - (p.days ?? BACK[p.tf]) * DAY, to);
  return json({ ...info, inst: p.inst, tf: p.tf, tick: TICK[p.inst], bars: bars.map((b) => [b.t, b.o, b.h, b.l, b.c, b.v]) });
});
