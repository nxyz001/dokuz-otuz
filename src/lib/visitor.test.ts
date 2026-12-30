import { describe, expect, it } from "vitest";
import { newVisitor, validVisitor } from "./visitor";
describe("ziyaretçi numarası", () => {
  it("yeni numara geçerli ve her seferinde farklıdır", () => {
    const a = Array.from({ length: 200 }, newVisitor);
    expect(a.every(validVisitor)).toBe(true);
    expect(new Set(a).size).toBe(200);
  });
  it("bozuk değerleri reddeder", () => {
    expect(["", "kisa", "a".repeat(31), "a".repeat(33), "a".repeat(31) + "/", "a".repeat(31) + " ", undefined, null, 5].map(validVisitor)).toEqual(Array(9).fill(false));
  });
});
