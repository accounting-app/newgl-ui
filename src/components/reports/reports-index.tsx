"use client";

import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { REPORT_NAV_ITEMS, type ReportType } from "@/constants/reports";

// QuickBooks Online's Standard reports: a search box, then collapsible groups
// with the report names in two columns.
const GROUPS: { title: string; types: ReportType[] }[] = [
  { title: "Business overview", types: ["profit_loss", "balance_sheet", "pl_detail"] },
  { title: "Who owes you and what you owe", types: ["aging", "by_payee"] },
  { title: "For my accountant", types: ["trial_balance"] }
];

// Anything not listed above still shows, so a new report can't go missing.
const grouped = new Set(GROUPS.flatMap((group) => group.types));
const others = REPORT_NAV_ITEMS.filter((item) => !grouped.has(item.type)).map((item) => item.type);
const ALL_GROUPS = others.length > 0 ? [...GROUPS, { title: "Other reports", types: others }] : GROUPS;

export function ReportsIndex() {
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const needle = query.trim().toLowerCase();

  const groups = ALL_GROUPS.map((group) => ({
    title: group.title,
    items: group.types
      .flatMap((type) => REPORT_NAV_ITEMS.filter((item) => item.type === type))
      .filter((item) => item.label.toLowerCase().includes(needle))
  })).filter((group) => group.items.length > 0);

  function toggle(title: string) {
    setClosed((current) => {
      const next = new Set(current);
      if (!next.delete(title)) next.add(title);
      return next;
    });
  }

  return (
    <main className="h-full overflow-auto bg-[var(--color-container-background-primary)] p-5">
      <h1 className={PAGE_TITLE_CLASS}>Standard Reports</h1>

      <div className="relative mb-5 w-full max-w-sm">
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

      {groups.length === 0 ? <p className="text-sm text-[var(--color-text-primary)]">No reports match your search.</p> : null}

      <div className="flex flex-col gap-4">
        {groups.map((group) => {
          // A search always shows its matches, even inside a collapsed group.
          const open = needle !== "" || !closed.has(group.title);
          const Chevron = open ? ChevronDown : ChevronRight;
          return (
            <section key={group.title} className="rounded-lg border border-[var(--color-divider-tertiary)] px-4 py-3">
              <h2>
                <button type="button" onClick={() => toggle(group.title)} aria-expanded={open} className="flex items-center gap-2 text-base font-semibold text-[var(--color-text-global)]">
                  <Chevron className="h-4 w-4" aria-hidden="true" />
                  {group.title}
                </button>
              </h2>
              {open ? (
                <ul className="mt-2 grid gap-x-8 pl-6 md:grid-cols-2">
                  {group.items.map(({ href, icon: Icon, label }) => (
                    <li key={href} className="border-t border-[var(--color-divider-tertiary)]">
                      <Link href={href} className="flex items-center justify-between py-2.5 text-[13px] text-[var(--color-text-primary)] hover:text-[var(--color-link-action)]">
                        {label}
                        <Icon className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>
    </main>
  );
}
