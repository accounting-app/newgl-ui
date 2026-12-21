"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";

const REPORTS = [["/reports/profit-loss", "Profit and Loss"], ["/reports/balance-sheet", "Balance Sheet"], ["/reports/trial-balance", "Trial Balance"], ["/reports/pl-detail", "Profit and Loss Detail"], ["/reports/sales-tax", "Sales Tax"]] as const;

/** RightTool Split View: two reports next to each other, each with its own dates. */
export function SplitReportsPage() {
  const params = useSearchParams();
  const [left, setLeft] = useState(params.get("left") ?? REPORTS[0][0]);
  const [right, setRight] = useState(params.get("right") ?? REPORTS[1][0]);
  const pick = (value: string, set: (v: string) => void) => (
    <select aria-label="Report" value={value} onChange={(e) => set(e.target.value)} className="h-9 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-sm">
      {REPORTS.map(([href, label]) => <option key={href} value={href}>{label}</option>)}
    </select>
  );
  return (
    <div className="flex h-[calc(100vh-70px)] flex-col px-4 py-3">
      <h1 className={`${PAGE_TITLE_CLASS} mb-2`}>Reports side by side</h1>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        {([[left, setLeft], [right, setRight]] as const).map(([value, set], i) => (
          <div key={i} className="flex min-h-0 flex-col gap-2">
            {pick(value, set)}
            <iframe title={`Report ${i + 1}`} src={value} className="min-h-0 flex-1 rounded border border-[var(--color-divider-tertiary)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
