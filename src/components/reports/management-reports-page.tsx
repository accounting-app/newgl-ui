"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { printHtml } from "@/lib/print/transaction-print";
import { managementPrintHtml } from "@/lib/reports/management";
import { useManagementReports } from "@/lib/reports/use-management-reports";
import { useCompanyName } from "@/lib/company/use-company-name";

/** QBO's "Management reports": the reports added from the report pages, printed together as one package. */
export function ManagementReportsPage() {
  const companyName = useCompanyName();
  const [reports, setReports, hydrated] = useManagementReports();
  const [packageTitle, setPackageTitle] = useState("Management report");

  return (
    <>
      <Link href="/reports" className="mb-2 flex items-center gap-1 text-sm text-[var(--color-link-action)] hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />Standard Reports
      </Link>
      <h1 className={PAGE_TITLE_CLASS}>Management reports</h1>

      {!hydrated ? (
        <p className="text-sm">Loading…</p>
      ) : reports.length === 0 ? (
        <p className="text-sm">No reports yet. Open a Profit and Loss or Balance Sheet, then choose “Add to Management reports” in its ⋮ menu.</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-4">
            <label className="text-sm">
              <span className="mb-1 block">Cover title</span>
              <input value={packageTitle} onChange={(event) => setPackageTitle(event.target.value)} className="h-10 w-[320px] rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-sm" />
            </label>
            <Button onClick={() => printHtml(managementPrintHtml(companyName, packageTitle.trim() || "Management report", reports))}>Print all</Button>
          </div>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase">
                <th className="py-2">Report</th>
                <th className="py-2">Period</th>
                <th className="py-2">Added</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id} className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="py-2">{report.title}</td>
                  <td className="py-2">{report.period}</td>
                  <td className="py-2">{new Date(report.addedAt).toLocaleDateString("en-US")}</td>
                  <td className="py-2 text-right">
                    <button type="button" onClick={() => printHtml(managementPrintHtml(companyName, report.title, [report]))} className="mr-4 text-[var(--color-link-action)] hover:underline">Print</button>
                    <button type="button" onClick={() => setReports((current) => current.filter((r) => r.id !== report.id))} className="text-[var(--color-link-action)] hover:underline">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-[var(--color-icon-secondary)]">Each report keeps the figures it had when you added it.</p>
        </>
      )}
    </>
  );
}
