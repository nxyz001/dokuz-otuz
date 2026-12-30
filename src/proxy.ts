import { NextResponse, type NextRequest } from "next/server";
import { accessState, COOKIE, tokenOk } from "@/lib/access";
import { newVisitor, validVisitor, VISITOR_COOKIE, VISITOR_DAYS, VISITOR_HEADER } from "@/lib/visitor";

/** Erişim kodu denetimi: sayfalar giriş ekranına gider, API 401 döner. */
export function proxy(r: NextRequest) {
  const a = accessState(), { pathname, search } = r.nextUrl;
  if (a === "misconfigured") return new NextResponse("Site kapalı: SITE_CODE (en az 10 karakter) ya da SITE_PUBLIC=evet tanımlı değil.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (a === "locked" && pathname !== "/giris" && !tokenOk(r.cookies.get(COOKIE)?.value)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Erişim kodu gerekiyor. Sayfayı yenileyip kodu gir." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const u = r.nextUrl.clone(); u.pathname = "/giris"; u.search = ""; if (pathname !== "/") u.searchParams.set("next", pathname + search);
    return NextResponse.redirect(u);
  }
  // Ziyaretçi numarası: çerezdeki geçerliyse o, değilse yenisi. Başlığı her zaman burada yazarız, dışarıdan gelen ezilir.
  const had = r.cookies.get(VISITOR_COOKIE)?.value, id = validVisitor(had) ? had : newVisitor();
  const h = new Headers(r.headers); h.set(VISITOR_HEADER, id);
  const n = NextResponse.next({ request: { headers: h } });
  if (id !== had) n.cookies.set(VISITOR_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: VISITOR_DAYS * 86_400, secure: !!process.env.VERCEL || r.headers.get("x-forwarded-proto") === "https" });
  n.headers.set("X-Robots-Tag", "noindex, nofollow"); n.headers.set("X-Frame-Options", "DENY"); return n;
}
// Yalnızca gizli olmayan dosyalar dışarıda: derlenmiş kod ve stil, simgeler, ana ekran tanımı
export const config = { matcher: ["/((?!_next/static/|icon\\.svg$|icon-192\\.png$|icon-512\\.png$|apple-icon\\.png$|manifest\\.webmanifest$).*)"] };
