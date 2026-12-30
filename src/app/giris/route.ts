import { and, count, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db/client";
import { loginFails } from "@/db/schema";
import { accessState, codeOk, COOKIE, COOKIE_DAYS, safeNext, tokenFor } from "@/lib/access";
import { guard, q } from "../api/util";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), WINDOW = 15 * 60_000;
const go = (to: string, extra: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store", ...extra } });
/** Sitenin kendisi yüklenmez: kod girilmeden ayarlar ya da veri tarayıcıya gitmez. */
const page = (next: string, error = "", status = 200) => new Response(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex">
<meta name="theme-color" content="#f6f7f9" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#15181d" media="(prefers-color-scheme: dark)"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Dokuz Otuz">
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/apple-icon.png"><link rel="icon" href="/icon.svg"><title>Giriş | Dokuz Otuz</title><style>
:root{color-scheme:light dark;--bg:#f6f7f9;--panel:#fff;--line:#c9d0d8;--ink:#1b222c;--soft:#5b6675;--accent:#2a5cab;--bad:#c53a48}
@media(prefers-color-scheme:dark){:root{--bg:#15181d;--panel:#1c2026;--line:#46505d;--ink:#e8ebef;--soft:#9ea9b7;--accent:#8ab4f3;--bad:#f0707c}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,"Segoe UI",sans-serif}
main{width:100%;max-width:340px;margin-bottom:12vh}img{display:block;border-radius:14px;margin-bottom:20px}h1{margin:0;font-size:1.6rem;line-height:1.2}p{margin:.4rem 0 1.4rem;color:var(--soft)}
label{display:block;margin-bottom:.35rem;font-weight:600}input,button{width:100%;min-height:48px;border-radius:10px;font:inherit;padding:0 14px}input{border:1px solid var(--line);background:var(--panel);color:var(--ink)}
button{margin-top:12px;border:0;background:var(--accent);color:var(--panel);font-weight:650;cursor:pointer}.e{color:var(--bad);margin:.6rem 0 0}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}</style></head>
<body><main><img src="/apple-icon.png" width="60" height="60" alt=""><h1>Dokuz Otuz</h1><p>Siteyi açmak için erişim kodunu gir.</p>
<form method="post" action="/giris"><input type="hidden" name="next" value="${esc(next)}"><label for="k">Erişim kodu</label><input id="k" name="code" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="200" required autofocus${error ? ' aria-describedby="e" aria-invalid="true"' : ""}>${error ? `<p class="e" id="e" role="alert">${esc(error)}</p>` : ""}<button>Giriş yap</button></form></main></body></html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });

export const GET = guard(async (r: Request) => (accessState() === "locked" ? page(safeNext(q(r).next)) : go("/")));
export const POST = guard(async (r: Request) => {
  if (accessState() !== "locked") return go("/");
  const f = await r.formData(), next = safeNext(f.get("next")), d = await db(), now = Date.now(), code = f.get("code");
  // Kod denemesi sınırı: adres başına 10, toplamda 200 yanlış / 15 dakika. Sayaç veritabanında durur, sunucu yenilense de sıfırlanmaz.
  const ip = (r.headers.get("x-real-ip") ?? r.headers.get("x-forwarded-for")?.split(",")[0] ?? "yerel").trim().slice(0, 64), recent = gt(loginFails.ts, now - WINDOW);
  const [[a], [b]] = await Promise.all([d.select({ n: count() }).from(loginFails).where(and(eq(loginFails.ip, ip), recent)), d.select({ n: count() }).from(loginFails).where(recent)]);
  if (a.n >= 10 || b.n >= 200) return page(next, "Çok fazla yanlış deneme oldu. 15 dakika sonra yeniden dene.", 429);
  if (typeof code !== "string" || !codeOk(code)) {
    await d.insert(loginFails).values({ ip, ts: now }); await d.delete(loginFails).where(lt(loginFails.ts, now - 86_400_000));
    return page(next, "Kod yanlış. Büyük ve küçük harflere dikkat et.", 401);
  }
  const secure = process.env.VERCEL || r.headers.get("x-forwarded-proto") === "https" ? "; Secure" : "";
  return go(next, { "Set-Cookie": `${COOKIE}=${tokenFor(process.env.SITE_CODE!)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_DAYS * 86_400}${secure}` });
});
