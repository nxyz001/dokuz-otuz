import { NextResponse } from "next/server";
import { ZodError } from "zod";
export const json = (x: unknown, status = 200) => NextResponse.json(x, { status, headers: { "Cache-Control": "no-store" } });
/** Hataları tek biçimde döndürür; istemci metni ekranda gösterir. */
export const guard = <A extends unknown[]>(fn: (...a: A) => Promise<Response>) => async (...a: A) => {
  // Yazma istekleri yalnızca sitenin kendisinden gelebilir: başka bir sekmedeki site veriyi değiştiremez.
  const r = a[0];
  if (r instanceof Request && r.method !== "GET") {
    const o = r.headers.get("origin");
    if (o && (!URL.canParse(o) || new URL(o).host !== (r.headers.get("x-forwarded-host") ?? r.headers.get("host")))) return json({ error: "Bu istek siteden gelmiyor." }, 403);
  }
  try { return await fn(...a); }
  catch (e) {
    if (e instanceof ZodError || e instanceof SyntaxError) return json({ error: "Gönderilen bilgi geçersiz." }, 400);
    console.error(e); return json({ error: e instanceof Error ? e.message : "Beklenmeyen hata" }, 500);
  }
};
export const q = (r: Request) => Object.fromEntries(new URL(r.url).searchParams);
