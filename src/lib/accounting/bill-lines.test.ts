import { describe, expect, test } from "bun:test";
import { singleBillCategory } from "./bill-lines";

const line = (categoryAccountId: string, amount: string) => ({ categoryAccountId, amount });

describe("singleBillCategory", () => {
  test("combines lines that share a category and ignores empty lines", () => {
    expect(singleBillCategory([line("rent", "10"), line("rent", "5"), line("", "")])).toEqual({ categoryAccountId: "rent" });
  });
  test("refuses different categories", () => {
    expect("problem" in singleBillCategory([line("rent", "10"), line("fees", "5")])).toBe(true);
  });
  test("refuses an amount without a category, and no amounts at all", () => {
    expect("problem" in singleBillCategory([line("rent", "10"), line("", "5")])).toBe(true);
    expect("problem" in singleBillCategory([line("rent", "")])).toBe(true);
  });
});
