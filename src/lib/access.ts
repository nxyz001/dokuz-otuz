import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Erişim kodu: SITE_CODE tanımlıysa siteye yalnızca kodu bilen girer. Yayında (Vercel) kod zorunludur. */
export const COOKIE = "giris", MIN_CODE = 10, COOKIE_DAYS = 180;
export type Access = "open" | "locked" | "misconfigured";
export function accessState(env: { SITE_CODE?: string; VERCEL?: string } = process.env as never): Access {
  const code = env.SITE_CODE?.trim(); if (!code) return env.VERCEL ? "misconfigured" : "open";
  return code.length < MIN_CODE ? "misconfigured" : "locked";
}
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
/** Çerezde kodun kendisi durmaz. Kod değişince eski çerezler geçersiz olur. */
export const tokenFor = (code: string) => createHmac("sha256", code.trim()).update("dokuz-otuz-giris-1").digest("base64url");
export const codeOk = (given: string, code = process.env.SITE_CODE ?? "") => code.trim() !== "" && same(given.trim(), code.trim());
export const tokenOk = (given: string | undefined, code = process.env.SITE_CODE ?? "") => !!given && code.trim() !== "" && same(given, tokenFor(code));
/** Girişten sonra yalnızca bu sitedeki bir sayfaya dönülür. */
export function safeNext(x: unknown): string {
  if (typeof x !== "string" || !x.startsWith("/")) return "/";
  try { const u = new URL(x, "http://site.invalid"); return u.host === "site.invalid" && !u.pathname.startsWith("//") && !/^\/(api|giris)(\/|$)/.test(u.pathname) ? u.pathname + u.search : "/"; } catch { return "/"; }
}
