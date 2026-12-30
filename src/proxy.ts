import { NextResponse, type NextRequest } from "next/server";
import { accessState, COOKIE, tokenOk } from "@/lib/access";

/** Erişim kodu denetimi: sayfalar giriş ekranına gider, API 401 döner. */
export function proxy(r: NextRequest) {
  const a = accessState(), { pathname, search } = r.nextUrl;
  if (a === "misconfigured") return new NextResponse("Site kapalı: SITE_CODE tanımlı değil ya da 10 karakterden kısa.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (a === "locked" && pathname !== "/giris" && !tokenOk(r.cookies.get(COOKIE)?.value)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Erişim kodu gerekiyor. Sayfayı yenileyip kodu gir." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const u = r.nextUrl.clone(); u.pathname = "/giris"; u.search = ""; if (pathname !== "/") u.searchParams.set("next", pathname + search);
    return NextResponse.redirect(u);
  }
  const n = NextResponse.next(); n.headers.set("X-Robots-Tag", "noindex, nofollow"); n.headers.set("X-Frame-Options", "DENY"); return n;
}
// Yalnızca gizli olmayan dosyalar dışarıda: derlenmiş kod ve stil, simgeler, ana ekran tanımı
export const config = { matcher: ["/((?!_next/static/|icon\\.svg$|icon-192\\.png$|icon-512\\.png$|apple-icon\\.png$|manifest\\.webmanifest$).*)"] };
