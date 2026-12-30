import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { userMarks } from "@/db/schema";
import { MARK_NOTE } from "@/lib/settings";
import { guard, json, q } from "../util";
const inst = z.enum(["NQ", "NAS100"]), id = z.string().regex(/^[a-z0-9]{8,40}$/);
const mark = z.object({ id, instrumentId: inst, ts: z.number().int().positive(), price: z.number().finite().positive(), note: z.string().trim().max(MARK_NOTE) });
export const GET = guard(async (r: Request) => json(await (await db()).select().from(userMarks).where(eq(userMarks.instrumentId, inst.parse(q(r).inst))).orderBy(asc(userMarks.ts))));
/** Kimliği tarayıcı verir: aynı istek iki kez gelse de tek işaret kalır. */
export const PUT = guard(async (r: Request) => { const m = mark.parse(await r.json()); await (await db()).insert(userMarks).values(m).onConflictDoUpdate({ target: userMarks.id, set: { ts: m.ts, price: m.price, note: m.note } }); return json(m); });
export const DELETE = guard(async (r: Request) => { const x = q(r); await (await db()).delete(userMarks).where(and(eq(userMarks.id, id.parse(x.id)), eq(userMarks.instrumentId, inst.parse(x.inst)))); return json({ ok: true }); });
