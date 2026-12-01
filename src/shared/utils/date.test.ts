import { describe, expect, test } from "bun:test";
import { formatUsDate } from "./date";

describe("formatUsDate", () => {
  test("shows month/day/year without shifting the day", () => {
    expect(formatUsDate("2026-10-01")).toBe("10/01/2026");
  });
  test("leaves other text alone", () => {
    expect(formatUsDate("--")).toBe("--");
    expect(formatUsDate("")).toBe("");
  });
});
