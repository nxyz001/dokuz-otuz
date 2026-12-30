import { z } from "zod";
import { storeBars } from "@/data/service";
import { isValidBar } from "@/data/csv";
import { TFS } from "@/engine/types";
import { guard, json } from "../util";
const x = z.number();
const body = z.object({ inst: z.enum(["NQ", "NAS100", "ES", "YM"]), tf: z.enum(TFS), rows: z.array(z.tuple([x, x, x, x, x, x])).max(20_000) });
export const POST = guard(async (r: Request) => {
  const b = body.parse(await r.json());
  const bars = b.rows.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })).filter(isValidBar);
  await storeBars(b.inst, "csv", b.tf, bars);
  return json({ stored: bars.length });
});
