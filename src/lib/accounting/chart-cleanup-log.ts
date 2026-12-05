import { useCallback } from "react";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";

// The Chart of accounts "Cleanup history": what was changed in edit mode or a cleanup session, kept in this browser per company.
export type CleanupJob = "Edit mode" | "Cleanup session";

export type CleanupEntry = { id: string; at: string; job: CleanupJob; approvedBy: string; description: string };

export const CLEANUP_JOBS: CleanupJob[] = ["Edit mode", "Cleanup session"];

const MAX_ENTRIES = 500;

export function useCleanupLog(companyName: string) {
  const [entries, setEntries] = usePersistedJSON<CleanupEntry[]>(companyScopedKey(companyName, "chart-cleanup-log"), []);
  const record = useCallback(
    (job: CleanupJob, description: string) => {
      const entry: CleanupEntry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString(), job, approvedBy: "You", description };
      setEntries((current) => [entry, ...current].slice(0, MAX_ENTRIES));
    },
    [setEntries]
  );
  return { entries, record };
}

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
