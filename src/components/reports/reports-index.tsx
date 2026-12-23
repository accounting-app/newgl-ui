"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, Search } from "lucide-react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { REPORT_NAV_ITEMS } from "@/constants/reports";

// QuickBooks Online's Standard reports: one list, each name followed by a document icon that
// says what the report shows. The search box is ours.
export function ReportsIndex() {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const reports = REPORT_NAV_ITEMS.filter((item) => item.label.toLowerCase().includes(needle));

  return (
    <div className="max-w-3xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Standard Reports</h1>
        <Link href="/reports/management" className="text-sm font-medium text-[var(--color-link-action)] hover:underline">Management reports</Link>
        <Link href="/saved-reports" className="text-sm font-medium text-[var(--color-link-action)] hover:underline">Saved reports</Link>
        <Link href="/split-reports" className="text-sm font-medium text-[var(--color-link-action)] hover:underline">Reports side by side</Link>
        <div className="relative w-full max-w-64">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type report name here"
            aria-label="Find a report"
            className="h-9 w-full rounded border border-[var(--color-field-border)] bg-[var(--color-container-background-primary)] pl-3 pr-9 text-sm text-[var(--color-text-global)]"
          />
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
      </div>

      {reports.length === 0 ? <p className="text-sm text-[var(--color-text-primary)]">No reports match your search.</p> : null}

      <ul>
        {reports.map((report) => (
          <li key={report.href} className="border-b border-[var(--color-divider-tertiary)]">
            <Link href={report.href} className="flex items-center gap-4 px-2.5 py-4 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)]">
              {report.label}
              <span title={report.description}>
                <FileText className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-label={report.description} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
