import type { CleanupEntry } from "@/lib/services/chart-cleanup-service";

/** The date filter choices on the history screen: label and how many days back (null = all time). */
export const CLEANUP_DATE_RANGES: { value: string; label: string; days: number | null }[] = [
  { value: "90", label: "All in past 90 days", days: 90 },
  { value: "30", label: "Past 30 days", days: 30 },
  { value: "7", label: "Past 7 days", days: 7 },
  { value: "all", label: "All time", days: null }
];

export function filterCleanupEntries(entries: CleanupEntry[], range: string, job: string, approvedBy: string, now = Date.now()): CleanupEntry[] {
  const days = CLEANUP_DATE_RANGES.find((r) => r.value === range)?.days ?? null;
  const since = days === null ? 0 : now - days * 86_400_000;
  return entries.filter((e) => new Date(e.at).getTime() >= since && (job === "all" || e.job === job) && (approvedBy === "anyone" || e.approvedBy === approvedBy));
}
