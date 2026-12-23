"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey } from "@/lib/local-store/use-local-collection";
import { useCompanyData } from "@/lib/local-store/use-company-data";
import type { SavedReport } from "@/lib/reports/saved-reports";

const TYPE_LABEL: Record<string, { label: string; href: string }> = { profit_loss: { label: "Profit and Loss", href: "/reports/profit-loss" }, balance_sheet: { label: "Balance Sheet", href: "/reports/balance-sheet" } };

// RIGHTTOOL #258 Manage Custom/Saved Reports (Modern Only)
/** RightTool "Manage Custom/Saved Reports" with created and last modified: every saved report in one list, to open, rename or delete. */
export function ManageSavedReportsPage() {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const [saved, setSaved] = useCompanyData<SavedReport[]>(activeCompany ? companyScopedKey(activeCompany.name, "saved-reports") : "newgl:phase1:pending:saved-reports", []);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const rows = [...saved].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return (
    <div className="px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-1`}>Saved reports</h1>
      <p className="mb-4 text-sm text-[var(--color-text-primary)]">Everything saved with Save As on the Profit and Loss and the Balance Sheet. Open one from the report itself with Run Presets.</p>
      {ticked.size > 0 ? <div className="mb-3 flex items-center gap-3 text-sm"><span className="font-medium">{ticked.size} selected</span><Button size="sm" variant="secondary" onClick={() => { if (window.confirm(`Delete ${ticked.size} saved report${ticked.size === 1 ? "" : "s"}?`)) { setSaved(saved.filter((r) => !ticked.has(r.id))); setTicked(new Set()); } }}>Delete</Button></div> : null}
      <table className="w-full max-w-4xl text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="w-8 py-2"><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && rows.every((r) => ticked.has(r.id))} onChange={(e) => setTicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th><th>Name</th><th>Report</th><th>Last saved</th><th /></tr></thead>
        <tbody>
          {rows.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-[var(--color-text-primary)]">No saved reports yet.</td></tr> : rows.map((r) => (
            <tr key={r.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="py-2"><input type="checkbox" aria-label={`Select ${r.name}`} checked={ticked.has(r.id)} onChange={() => setTicked((cur) => { const n = new Set(cur); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} /></td>
              <td className="font-medium">{r.name}</td><td>{TYPE_LABEL[r.reportType]?.label ?? r.reportType}</td><td>{new Date(r.savedAt).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td className="text-right"><button type="button" onClick={() => router.push(TYPE_LABEL[r.reportType]?.href ?? "/reports")} className="mr-3 text-[var(--color-link-action)] hover:underline">Open report</button><button type="button" onClick={() => { const name = window.prompt("New name", r.name)?.trim(); if (name) setSaved(saved.map((x) => (x.id === r.id ? { ...x, name } : x))); }} className="text-[var(--color-link-action)] hover:underline">Rename</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
