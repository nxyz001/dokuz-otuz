import { z } from "zod";
import { getAnalysis, getSettings, resolveSource } from "@/data/service";
import { scanReversals } from "@/engine/stats";
import { TICK } from "@/lib/settings";
import { guard, json, q } from "../util";
export const GET = guard(async (r: Request) => {
  const p = z.object({ inst: z.enum(["NQ", "NAS100"]), tf: z.enum(["1m", "5m", "15m"]).default("1m"), days: z.coerce.number().int().min(1).max(400).default(35) }).parse(q(r));
  const s = await getSettings(), info = await resolveSource(p.inst, s);
  const a = await getAnalysis(p.inst, info.source, p.tf, p.days, s);
  return json({ ...info, rows: scanReversals(a, TICK[p.inst], s.params), hasPeer: a.events.some((e) => e.type === "smt") });
});
