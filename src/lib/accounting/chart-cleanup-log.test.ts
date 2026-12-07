import { describe, expect, test } from "bun:test";
import type { CleanupEntry } from "@/lib/services/chart-cleanup-service";
import { filterCleanupEntries } from "./chart-cleanup-log";

const DAY = 86_400_000;
const now = Date.parse("2026-12-05T12:00:00Z");
const entry = (id: string, daysAgo: number, job: CleanupEntry["job"]): CleanupEntry => ({ id, at: new Date(now - daysAgo * DAY).toISOString(), job, approvedBy: "You", description: id });

describe("filterCleanupEntries", () => {
  const entries = [entry("a", 1, "Edit mode"), entry("b", 40, "Cleanup session"), entry("c", 200, "Edit mode")];
  test("past 90 days drops older entries", () => {
    expect(filterCleanupEntries(entries, "90", "all", "anyone", now).map((e) => e.id)).toEqual(["a", "b"]);
  });
  test("all time keeps everything", () => {
    expect(filterCleanupEntries(entries, "all", "all", "anyone", now)).toHaveLength(3);
  });
  test("job filter", () => {
    expect(filterCleanupEntries(entries, "all", "Edit mode", "anyone", now).map((e) => e.id)).toEqual(["a", "c"]);
  });
  test("approved by filter", () => {
    expect(filterCleanupEntries(entries, "all", "all", "Someone else", now)).toHaveLength(0);
  });
});
