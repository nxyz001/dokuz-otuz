import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { journal } from "@/db/schema";
import { guard, json, q } from "../util";
const n = z.number().finite().nullable();
const entry = z.object({
  id: z.number().int().optional(), dayNy: z.string().regex(/^\d{4}-\d\d-\d\d$/), instrumentId: z.enum(["NQ", "NAS100"]), setup: z.string().max(80), tags: z.string().max(200),
  notes: z.string().max(10_000), direction: z.enum(["long", "short"]).nullable(), screenshot: z.string().max(4_000_000).regex(/^data:image\/(png|jpeg|webp);base64,/).nullable(),
  plannedEntry: n, plannedStop: n, plannedTarget: n, resultR: n,
});
export const GET = guard(async () => json(await (await db()).select().from(journal).orderBy(desc(journal.dayNy), desc(journal.id))));
export const POST = guard(async (r: Request) => {
  const { id, ...v } = entry.parse(await r.json()), d = await db();
  const row = id ? await d.update(journal).set(v).where(eq(journal.id, id)).returning() : await d.insert(journal).values({ ...v, createdAt: Date.now() }).returning();
  return json(row[0]);
});
export const DELETE = guard(async (r: Request) => { await (await db()).delete(journal).where(eq(journal.id, z.coerce.number().int().parse(q(r).id))); return json({ ok: true }); });
