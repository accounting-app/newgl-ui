import { expect, test } from "bun:test";
import { stepRange, stepUnit } from "./report-period";

test("steps whole months, quarters and years", () => {
  expect(stepRange("2026-12-01", "2026-12-31", "this_month", 1)).toEqual({ from: "2027-01-01", to: "2027-01-31" });
  expect(stepRange("2026-03-01", "2026-03-31", "custom", -1)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  expect(stepRange("2026-10-01", "2026-12-31", "this_quarter", 1)).toEqual({ from: "2027-01-01", to: "2027-03-31" });
  expect(stepRange("2026-01-01", "2026-12-31", "custom", -1)).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  expect(stepRange("2024-01-01", "2024-02-29", "this_month", 1)).toEqual({ from: "2024-02-01", to: "2024-03-29" });
});
test("days, weeks and custom ranges", () => {
  expect(stepRange("2026-12-20", "2026-12-20", "today", -1)).toEqual({ from: "2026-12-19", to: "2026-12-19" });
  expect(stepRange("2026-12-13", "2026-12-19", "this_week", 1)).toEqual({ from: "2026-12-20", to: "2026-12-26" });
  expect(stepRange("2026-02-10", "2026-02-19", "custom", 1)).toEqual({ from: "2026-02-20", to: "2026-03-01" });
  expect(stepUnit("custom", "2026-02-10", "2026-02-19")).toBeNull();
});
test("year to date keeps its end day", () => {
  expect(stepRange("2026-01-01", "2026-12-20", "this_year_to_date", -1)).toEqual({ from: "2025-01-01", to: "2025-12-20" });
});

import { stepRangeWithMemory } from "./report-period";
{
  test("year to date keeps stepping by a year, forwards and back", () => {
    const a = stepRangeWithMemory("2026-01-01", "2026-12-22", "this_year_to_date", -1, null);
    expect(a.from).toBe("2025-01-01");
    expect(a.to).toBe("2025-12-22");
    const b = stepRangeWithMemory(a.from, a.to, "custom", 1, a.memory);
    expect(b.from).toBe("2026-01-01");
    expect(b.to).toBe("2026-12-22");
  });
  test("typed dates ignore the memory", () => {
    const a = stepRangeWithMemory("2026-01-01", "2026-12-22", "this_year_to_date", -1, null);
    const b = stepRangeWithMemory("2025-03-05", "2025-03-14", "custom", 1, a.memory);
    expect(b.from).toBe("2025-03-15");
  });
}
