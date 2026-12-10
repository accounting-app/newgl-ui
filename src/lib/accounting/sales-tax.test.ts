import { describe, expect, test } from "bun:test";
import { parsePercent, taxCents } from "./sales-tax";

describe("sales tax", () => {
  test("rounds to the cent", () => {
    expect(taxCents(10000, 8.25)).toBe(825);
    expect(taxCents(999, 7)).toBe(70);
    expect(taxCents(1, 8)).toBe(0);
  });
  test("no tax without a rate or an amount", () => {
    expect(taxCents(0, 8)).toBe(0);
    expect(taxCents(500, 0)).toBe(0);
  });
  test("reads a typed rate", () => {
    expect(parsePercent("8.25%")).toBe(8.25);
    expect(parsePercent(" 7 ")).toBe(7);
    expect(parsePercent("0")).toBeNull();
    expect(parsePercent("abc")).toBeNull();
    expect(parsePercent("101")).toBeNull();
  });
});
