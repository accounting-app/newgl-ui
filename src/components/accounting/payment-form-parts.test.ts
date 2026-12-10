import { describe, expect, test } from "bun:test";
import { daysPastDue, filterAndSortCredits } from "./payment-form-parts";

describe("daysPastDue", () => {
  test("counts whole days after the due date", () => expect(daysPastDue("2026-11-30", "2026-12-10")).toBe(10));
  test("is negative before the due date", () => expect(daysPastDue("2026-12-15", "2026-12-10")).toBe(-5));
});

describe("filterAndSortCredits", () => {
  const rows = [
    { date: "2000-01-01", amount: 10 },
    { date: "2999-01-01", amount: 5 },
    { date: "2998-01-01", amount: 99 }
  ];
  test("newest first by default", () => expect(filterAndSortCredits(rows, "all", "newest").map((r) => r.date)[0]).toBe("2999-01-01"));
  test("largest amount", () => expect(filterAndSortCredits(rows, "all", "largest")[0].amount).toBe(99));
  test("older than 30 days", () => expect(filterAndSortCredits(rows, "older", "newest")).toEqual([rows[0]]));
  test("last 30 days", () => expect(filterAndSortCredits(rows, "last30", "newest")).toHaveLength(2));
});
