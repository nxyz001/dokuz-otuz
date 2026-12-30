import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { userMarks } from "@/db/schema";
import { visitorId } from "@/data/visitor";
import { MARK_NOTE } from "@/lib/settings";
import { guard, json, q } from "../util";
const inst = z.enum(["NQ", "NAS100"]), id = z.string().regex(/^[a-z0-9]{8,40}$/);
const mark = z.object({ id, instrumentId: inst, ts: z.number().int().positive(), price: z.number().finite().positive(), note: z.string().trim().max(MARK_NOTE) });
const MAX = 500; // bir ziyaretçinin en fazla kaç işareti olabilir
const own = (v: string, i: string) => and(eq(userMarks.visitorId, v), eq(userMarks.instrumentId, i));
export const GET = guard(async (r: Request) => {
  const v = await visitorId(), rows = await (await db()).select().from(userMarks).where(own(v, inst.parse(q(r).inst))).orderBy(asc(userMarks.ts));
  return json(rows.map(({ visitorId: _, ...m }) => m));
});
/** Kimliği tarayıcı verir: aynı istek iki kez gelse de tek işaret kalır. */
export const PUT = guard(async (r: Request) => {
  const m = mark.parse(await r.json()), v = await visitorId(), d = await db();
  const [[have], [{ n }]] = await Promise.all([d.select({ id: userMarks.id }).from(userMarks).where(and(eq(userMarks.id, m.id), eq(userMarks.visitorId, v))), d.select({ n: count() }).from(userMarks).where(eq(userMarks.visitorId, v))]);
  if (!have && n >= MAX) return json({ error: `En fazla ${MAX} işaret koyabilirsin. Eskilerden birkaçını sil.` }, 409);
  // Aynı numara başkasının işaretine denk gelse bile o satır değişmez (setWhere)
  await d.insert(userMarks).values({ ...m, visitorId: v }).onConflictDoUpdate({ target: userMarks.id, set: { ts: m.ts, price: m.price, note: m.note }, setWhere: eq(userMarks.visitorId, v) });
  return json(m);
});
export const DELETE = guard(async (r: Request) => { const x = q(r); await (await db()).delete(userMarks).where(and(eq(userMarks.id, id.parse(x.id)), own(await visitorId(), inst.parse(x.inst)))); return json({ ok: true }); });
