import { z } from "zod";
import { fetchFrom } from "@/data/service";
import { DAY } from "@/engine/time";
import { guard, json } from "../util";
export const maxDuration = 300;
const d = z.string().regex(/^\d{4}-\d\d-\d\d$/).transform((x) => Date.parse(x + "T00:00:00Z"));
export const POST = guard(async (r: Request) => {
  const p = z.object({ provider: z.enum(["databento", "oanda"]), inst: z.enum(["NQ", "NAS100", "ES", "YM"]), from: d, to: d }).parse(await r.json());
  return json({ stored: await fetchFrom(p.provider, p.inst, p.from, Math.min(p.to + DAY, Date.now())) });
});
