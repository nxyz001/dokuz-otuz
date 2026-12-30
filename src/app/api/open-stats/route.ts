import { z } from "zod";
import { getOpenStats, getSettings, resolveSource } from "@/data/service";
import { REF_SETS } from "@/engine/params";
import { summarize } from "@/engine/summary";
import { guard, json, q } from "../util";
export const GET = guard(async (r: Request) => {
  const p = z.object({ inst: z.enum(["NQ", "NAS100"]), tf: z.enum(["1m", "5m"]).default("1m") }).parse(q(r));
  const s = await getSettings(), info = await resolveSource(p.inst, s);
  const [rows, rnd] = await Promise.all([getOpenStats(p.inst, info.source, p.tf, s), getOpenStats("NQ", "sample", p.tf, s)]);
  const random = Object.fromEntries(REF_SETS.map((ref) => [ref, summarize(rnd.filter((x) => x.ref === ref))]));
  return json({ ...info, rows, random });
});
