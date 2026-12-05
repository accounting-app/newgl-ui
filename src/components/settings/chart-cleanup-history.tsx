"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Select } from "@/components/ui/select";
import { CLEANUP_DATE_RANGES, filterCleanupEntries } from "@/lib/accounting/chart-cleanup-log";
import { CLEANUP_JOBS, listCleanupEntries, type CleanupEntry } from "@/lib/services/chart-cleanup-service";

const usDateTime = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });

// QBO's Chart of accounts / Cleanup history: filters (date, job, approved by) over a table of what was changed.
export function ChartCleanupHistory() {
  const [entries, setEntries] = useState<CleanupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    listCleanupEntries()
      .then(setEntries)
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : "Could not load the cleanup history"))
      .finally(() => setLoading(false));
  }, []);
  const [range, setRange] = useState("90");
  const [job, setJob] = useState("all");
  const [approvedBy, setApprovedBy] = useState("anyone");
  const shown = useMemo(() => filterCleanupEntries(entries, range, job, approvedBy), [entries, range, job, approvedBy]);
  const people = useMemo(() => [...new Set(entries.map((e) => e.approvedBy))], [entries]);

  return (
    <>
      <PageHeader
        section="Accounting / Chart of accounts"
        title="Cleanup history"
        topRight={
          <Link href="/all-apps/chart-of-accounts" className="text-sm font-medium text-[var(--color-action-standard)] hover:underline">
            Back to chart of accounts
          </Link>
        }
      />
      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div className="w-[240px]">
          <Select label="Date changed" placeholder="All in past 90 days" value={range} onChange={setRange} options={CLEANUP_DATE_RANGES.map((r) => ({ value: r.value, label: r.label }))} allowCustomValue={false} />
        </div>
        <div className="w-[240px]">
          <Select label="Job" placeholder="All" value={job} onChange={setJob} options={[{ value: "all", label: "All" }, ...CLEANUP_JOBS.map((j) => ({ value: j, label: j }))]} allowCustomValue={false} />
        </div>
        <div className="w-[240px]">
          <Select label="Approved by" placeholder="Anyone" value={approvedBy} onChange={setApprovedBy} options={[{ value: "anyone", label: "Anyone" }, ...people.map((p) => ({ value: p, label: p }))]} allowCustomValue={false} />
        </div>
      </div>
      <table className="mt-8 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-[var(--color-table-divider)] text-left text-[var(--color-text-global)]">
            <th className="px-3 py-3 font-semibold">Date changed</th>
            <th className="px-3 py-3 font-semibold">Job</th>
            <th className="px-3 py-3 font-semibold">Approved by</th>
            <th className="px-3 py-3 font-semibold">Description</th>
            <th className="px-3 py-3 text-right font-semibold">Action</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((entry) => (
            <tr key={entry.id} className="border-b border-[var(--color-table-divider)]">
              <td className="whitespace-nowrap px-3 py-3">{usDateTime(entry.at)}</td>
              <td className="px-3 py-3">{entry.job}</td>
              <td className="px-3 py-3">{entry.approvedBy}</td>
              <td className="px-3 py-3">{entry.description}</td>
              <td className="px-3 py-3 text-right text-[var(--color-text-disabled)]">--</td>
            </tr>
          ))}
          {shown.length === 0 ? (
            <tr>
              <td colSpan={5} className={`py-12 text-center text-2xl ${loadError ? "text-[var(--color-negative)]" : "text-[var(--color-text-global)]"}`}>
                {loading ? "Loading…" : (loadError ?? "No cleanups in this date range.")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}
