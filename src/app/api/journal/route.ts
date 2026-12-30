import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { journal } from "@/db/schema";
import { visitorId } from "@/data/visitor";
import { guard, json, q } from "../util";
const n = z.number().finite().nullable();
const strip = ({ visitorId: _, ...e }: typeof journal.$inferSelect) => e;
const entry = z.object({
  id: z.number().int().optional(), dayNy: z.string().regex(/^\d{4}-\d\d-\d\d$/), instrumentId: z.enum(["NQ", "NAS100"]), setup: z.string().max(80), tags: z.string().max(200),
  notes: z.string().max(10_000), direction: z.enum(["long", "short"]).nullable(), screenshot: z.string().max(4_000_000).regex(/^data:image\/(png|jpeg|webp);base64,/).nullable(),
  plannedEntry: n, plannedStop: n, plannedTarget: n, resultR: n,
});
const MAX = 200; // bir ziyaretçinin en fazla kaç günlük kaydı olabilir (her kayıtta ekran görüntüsü olabilir)
export const GET = guard(async () => {
  const rows = await (await db()).select().from(journal).where(eq(journal.visitorId, await visitorId())).orderBy(desc(journal.dayNy), desc(journal.id));
  return json(rows.map(({ visitorId: _, ...e }) => e));
});
export const POST = guard(async (r: Request) => {
  const { id, ...v } = entry.parse(await r.json()), me = await visitorId(), d = await db();
  if (id) {
    const [row] = await d.update(journal).set(v).where(and(eq(journal.id, id), eq(journal.visitorId, me))).returning();
    return row ? json(strip(row)) : json({ error: "Bu kayıt bulunamadı." }, 404);
  }
  const [{ n }] = await d.select({ n: count() }).from(journal).where(eq(journal.visitorId, me));
  if (n >= MAX) return json({ error: `En fazla ${MAX} günlük kaydı tutabilirsin. Eskilerden birkaçını sil.` }, 409);
  const [row] = await d.insert(journal).values({ ...v, visitorId: me, createdAt: Date.now() }).returning();
  return json(strip(row));
});
export const DELETE = guard(async (r: Request) => { await (await db()).delete(journal).where(and(eq(journal.id, z.coerce.number().int().parse(q(r).id)), eq(journal.visitorId, await visitorId()))); return json({ ok: true }); });
