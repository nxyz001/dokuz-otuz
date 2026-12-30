/** Ziyaretçi numarası: her tarayıcıya verilen tahmin edilemez rastgele numara. Hesap değildir; çerez silinirse ya da başka cihazdan açılırsa yeni numara alınır. */
export const VISITOR_COOKIE = "zid", VISITOR_HEADER = "x-ziyaretci", VISITOR_DAYS = 730;
export const validVisitor = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{32}$/.test(x);
export function newVisitor(): string {
  const b = new Uint8Array(24); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replaceAll("+", "-").replaceAll("/", "_"); // 24 bayt = 32 karakter, dolgu yok
}
