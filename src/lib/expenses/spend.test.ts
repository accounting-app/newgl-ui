import { describe, expect, test } from "bun:test";
import { change, groupTotals, monthlyComparison, niceMax, periodRange, periodTitle, previousRange, type SpendEntry } from "./spend";

const entry = (date: string, amount: number, payee = "Airtek", category = "Utilities"): SpendEntry => ({ id: date + amount, date, amount, payee, category });

describe("spend periods", () => {
  test("a running quarter is compared with the same days of the quarter before", () => {
    expect(periodRange("this-quarter", "2026-12-14")).toEqual({ from: "2026-10-01", to: "2026-12-14" });
    expect(previousRange("this-quarter", "2026-12-14")).toEqual({ from: "2026-07-01", to: "2026-09-13" });
  });

  test("last periods are whole, across a year boundary", () => {
    expect(periodRange("last-month", "2026-01-10")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(previousRange("last-quarter", "2026-02-10")).toEqual({ from: "2025-07-01", to: "2025-09-30" });
    expect(periodTitle("last-quarter", "2026-02-10")).toBe("Q4 2025");
  });

  test("last 30 days and the 30 before", () => {
    expect(periodRange("last-30", "2026-12-14")).toEqual({ from: "2026-11-15", to: "2026-12-14" });
    expect(previousRange("last-30", "2026-12-14")).toEqual({ from: "2026-10-16", to: "2026-11-14" });
  });

  test("a short month before does not run into the current one", () => {
    expect(previousRange("this-month", "2026-03-31")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});

describe("spend figures", () => {
  test("months sit beside the same month last year", () => {
    const rows = monthlyComparison([entry("2026-10-05", 400), entry("2025-11-02", 50), entry("2026-12-20", 99)], "this-quarter", "2026-12-14");
    expect(rows.map((r) => [r.label, r.current, r.previous])).toEqual([
      ["O", 400, 0],
      ["N", 0, 50],
      ["D", 0, 0]
    ]);
  });

  test("change against the period before", () => {
    expect(change(30, 0)).toEqual({ up: true, percent: 100 });
    expect(change(75, 100)).toEqual({ up: false, percent: 25 });
    expect(change(0, 0)).toBeNull();
  });

  test("groups net refunds and drop what nets to nothing", () => {
    const groups = groupTotals([entry("2026-12-01", 20), entry("2026-12-02", 10), entry("2026-12-03", 5, "Acme"), entry("2026-12-04", -5, "Acme"), entry("2026-12-05", 3, "")], "payee");
    expect(groups).toEqual([
      { name: "Airtek", amount: 30 },
      { name: "No payee", amount: 3 }
    ]);
  });

  test("top gridline", () => {
    expect([niceMax(0), niceMax(400), niceMax(430)]).toEqual([100, 400, 500]);
  });
});
