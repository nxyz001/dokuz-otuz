import { describe, expect, it } from "vitest";
import { accessState, codeOk, safeNext, tokenFor, tokenOk } from "./access";
describe("erişim kodu", () => {
  it("bilgisayarda isteğe bağlı, yayında zorunludur", () => {
    expect([accessState({}), accessState({ VERCEL: "1" }), accessState({ VERCEL: "1", SITE_CODE: "  " }), accessState({ SITE_CODE: "kisa" }), accessState({ VERCEL: "1", SITE_CODE: "uzun-bir-kod" })]).toEqual(["open", "misconfigured", "misconfigured", "misconfigured", "locked"]);
  });
  it("yalnızca doğru kodu ve o koda ait çerezi kabul eder", () => {
    const k = "uzun-bir-kod";
    expect([codeOk(k, k), codeOk(` ${k} `, k), codeOk("Uzun-bir-kod", k), codeOk("", ""), codeOk("", k)]).toEqual([true, true, false, false, false]);
    expect([tokenOk(tokenFor(k), k), tokenOk(tokenFor("eski-uzun-kod"), k), tokenOk(k, k), tokenOk(undefined, k), tokenOk(tokenFor(""), "")]).toEqual([true, false, false, false, false]);
  });
  it("başka siteye yönlendirmez", () => {
    expect(["/grafik?day=2026-12-24", "//kotu.example", "/\\kotu.example", "https://kotu.example", "/a/..//kotu.example", "/api/settings", "/giris", null].map(safeNext)).toEqual(["/grafik?day=2026-12-24", "/", "/", "/", "/", "/", "/", "/"]);
  });
});
