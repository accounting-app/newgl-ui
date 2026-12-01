import { describe, expect, test } from "bun:test";
import { dueStatus } from "./due-status";

describe("dueStatus", () => {
  test("counts days until the due date", () => {
    expect(dueStatus("2026-12-28", "2026-11-30")).toEqual({ label: "Due in 28 days", overdue: false });
    expect(dueStatus("2026-12-01", "2026-11-30")).toEqual({ label: "Due in 1 day", overdue: false });
    expect(dueStatus("2026-11-30", "2026-11-30")).toEqual({ label: "Due today", overdue: false });
  });
  test("marks past dates overdue", () => {
    expect(dueStatus("2026-11-27", "2026-11-30")).toEqual({ label: "Overdue 3 days", overdue: true });
  });
  test("handles a missing date", () => {
    expect(dueStatus("", "2026-11-30").label).toBe("--");
  });
});
