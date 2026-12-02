import { describe, expect, test } from "bun:test";
import { formatUsDate, localTodayIso, todayIsoDate } from "./date";

describe("formatUsDate", () => {
  test("shows month/day/year without shifting the day", () => {
    expect(formatUsDate("2026-10-01")).toBe("10/01/2026");
  });
  test("leaves other text alone", () => {
    expect(formatUsDate("--")).toBe("--");
    expect(formatUsDate("")).toBe("");
  });
});

describe("localTodayIso", () => {
  test("uses the local calendar day, not the UTC one", () => {
    // 11:30pm local on 5 March: UTC may already be 6 March, local must stay 5 March.
    expect(localTodayIso(new Date(2026, 2, 5, 23, 30))).toBe("2026-03-05");
  });
  test("pads month and day", () => {
    expect(localTodayIso(new Date(2026, 0, 2, 0, 5))).toBe("2026-01-02");
  });
  test("todayIsoDate matches the local day", () => {
    expect(todayIsoDate()).toBe(localTodayIso());
  });
});
