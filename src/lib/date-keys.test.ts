import { describe, expect, test } from "bun:test";
import { applyDateKey } from "./date-keys";

const TODAY = "2026-12-20"; // a Sunday
describe("QuickBooks date keys", () => {
  test("today and days", () => {
    expect(applyDateKey("t", "2026-01-05", TODAY)).toBe(TODAY);
    expect(applyDateKey("+", "2026-12-31", TODAY)).toBe("2027-01-01");
    expect(applyDateKey("=", "2026-03-01", TODAY)).toBe("2026-03-02");
    expect(applyDateKey("-", "2026-03-01", TODAY)).toBe("2026-02-28");
  });
  test("week: Sunday to Saturday", () => {
    expect(applyDateKey("w", "2026-12-23", TODAY)).toBe("2026-12-20");
    expect(applyDateKey("w", "2026-12-20", TODAY)).toBe("2026-12-13");
    expect(applyDateKey("k", "2026-12-23", TODAY)).toBe("2026-12-26");
    expect(applyDateKey("k", "2026-12-26", TODAY)).toBe("2027-01-02");
  });
  test("month and year, pressed twice steps a period", () => {
    expect(applyDateKey("m", "2026-12-20", TODAY)).toBe("2026-12-01");
    expect(applyDateKey("m", "2026-12-01", TODAY)).toBe("2026-11-01");
    expect(applyDateKey("h", "2026-12-20", TODAY)).toBe("2026-12-31");
    expect(applyDateKey("h", "2026-12-31", TODAY)).toBe("2027-01-31");
    expect(applyDateKey("h", "2026-01-31", TODAY)).toBe("2026-02-28");
    expect(applyDateKey("y", "2026-12-20", TODAY)).toBe("2026-01-01");
    expect(applyDateKey("y", "2026-01-01", TODAY)).toBe("2025-01-01");
    expect(applyDateKey("r", "2026-06-01", TODAY)).toBe("2026-12-31");
    expect(applyDateKey("r", "2026-12-31", TODAY)).toBe("2027-12-31");
  });
  test("an empty field starts from today; other keys are ignored", () => {
    expect(applyDateKey("m", "", TODAY)).toBe("2026-12-01");
    expect(applyDateKey("a", "2026-01-05", TODAY)).toBeNull();
  });
});
