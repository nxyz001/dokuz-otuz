import { z } from "zod";
import { getAnalysis, getSettings, resolveSource } from "@/data/service";
import { zoneStats } from "@/engine/stats";
import { guard, json, q } from "../util";
const BACK = { "1m": 35, "5m": 60, "15m": 60, "1h": 200 };
export const GET = guard(async (r: Request) => {
  const p = z.object({ inst: z.enum(["NQ", "NAS100"]), tf: z.enum(["1m", "5m", "15m", "1h"]).default("5m") }).parse(q(r));
  const s = await getSettings(), info = await resolveSource(p.inst, s);
  const run = async (inst: "NQ" | "NAS100", src: typeof info.source) => { const a = await getAnalysis(inst, src, p.tf, BACK[p.tf], s); return zoneStats(a.zones, a.bars, p.tf, s.params); };
  const [rows, random] = await Promise.all([run(p.inst, info.source), run("NQ", "sample")]);
  return json({ ...info, rows, random });
});
