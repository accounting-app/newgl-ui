"use client";

import { SavedReportControls } from "@/components/reports/saved-report-controls";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { useCompany } from "@/lib/company/company-provider";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { formatUsDate } from "@/shared/utils/date";
import { DEBIT_NORMAL_CATEGORIES } from "@/modules/accounting/domain/accounting-reports";
import type { Account, LedgerPosting } from "@/modules/accounting/domain/models";
import { useUrlState } from "@/lib/url-state";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

/**
 * QBO's "Account QuickReport": every posted line of one account in date order with a running balance.
 * Opened from the Chart of accounts "Run report" for accounts that have a register (balance sheet accounts).
 */
function AccountQuickReport() {
  const accountId = useSearchParams().get("accountId") ?? "";
  const services = useMemo(() => getServiceContainer(), []);
  const { activeCompany } = useCompany();
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [postings, setPostings] = useState<LedgerPosting[]>([]);
  const [fromDate, setFromDate] = useUrlState("from", "");
  const [toDate, setToDate] = useUrlState("to", "");

  useEffect(() => {
    void services.accountService.listAccounts().then((all) => setAccount(all.find((a) => a.id === accountId) ?? null)).catch(() => setAccount(null));
    void services.ledgerService.listPostings().then(setPostings).catch(() => setPostings([]));
  }, [services, accountId]);

  const debitNormal = account ? DEBIT_NORMAL_CATEGORIES.has(account.category) : true;
  const { lines, opening } = useMemo(() => {
    const mine = postings.filter((p) => p.accountId === accountId && p.status === "POSTED").sort((a, b) => a.postingDate.localeCompare(b.postingDate));
    const signed = (p: LedgerPosting) => ((p.entryType === "DEBIT") === debitNormal ? p.amount : -p.amount);
    const before = mine.filter((p) => fromDate && p.postingDate < fromDate).reduce((sum, p) => sum + signed(p), 0);
    let running = before;
    const inRange = mine.filter((p) => (!fromDate || p.postingDate >= fromDate) && (!toDate || p.postingDate <= toDate));
    return { opening: before, lines: inRange.map((p) => { running += signed(p); return { posting: p, balance: running }; }) };
  }, [postings, accountId, debitNormal, fromDate, toDate]);

  const listData = (): ListData => ({
    title: `Account QuickReport - ${account?.name ?? ""}`,
    columns: ["Date", "No.", "Memo", "Debit", "Credit", "Balance"],
    rows: lines.map(({ posting: p, balance }) => [formatUsDate(p.postingDate), p.referenceNumber ?? "", p.memo ?? "", p.entryType === "DEBIT" ? money(p.amount) : "", p.entryType === "CREDIT" ? money(p.amount) : "", money(balance)])
  });

  if (account === undefined) return <p className="p-8 text-sm">Loading…</p>;
  if (account === null) return <p className="p-8 text-sm">Account not found. <Link href="/all-apps/chart-of-accounts" className="text-[var(--color-qbo-link)] hover:underline">Back to Chart of accounts</Link></p>;

  return (
    <div className="px-8 py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          <div className="w-44"><InputField label="From" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></div>
          <div className="w-44"><InputField label="To" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SavedReportControls reportType={`account-quick:${accountId}`} state={{ fromDate, toDate }} onRun={(saved) => { setFromDate(saved.fromDate); setToDate(saved.toDate); }} />
          <Button variant="secondary" size="sm" disabled={lines.length === 0} onClick={() => downloadCsv(listData(), "account-quickreport")}>Export</Button>
          <Button variant="secondary" size="sm" disabled={lines.length === 0} onClick={() => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.label || activeCompany.name))}>Print</Button>
        </div>
      </div>
      <div className="mx-auto max-w-[900px] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5">
        <div className="mb-4 text-center">
          <h1 className="mb-1 text-[22px] font-medium text-[var(--color-text-global)]">Account QuickReport</h1>
          <p className="text-base text-[var(--color-text-primary)]">{account.name}</p>
          <p className="text-xs text-[var(--color-icon-secondary)]">{fromDate || toDate ? `${fromDate ? formatUsDate(fromDate) : "Beginning"} - ${toDate ? formatUsDate(toDate) : "Today"}` : "All dates"}</p>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left">
              <th className="px-3 py-2">Date</th><th className="px-3 py-2">No.</th><th className="px-3 py-2">Memo</th>
              <th className="px-3 py-2 text-right">Debit</th><th className="px-3 py-2 text-right">Credit</th><th className="px-3 py-2 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {fromDate ? <tr className="border-b border-[var(--color-divider-tertiary)]"><td colSpan={5} className="px-3 py-2 font-medium">Beginning balance</td><td className="px-3 py-2 text-right">{money(opening)}</td></tr> : null}
            {lines.length === 0 ? <tr><td colSpan={6} className="px-3 py-8 text-center">There are no transactions for this account in this period.</td></tr> : lines.map(({ posting: p, balance }) => (
              <tr key={p.id} className="border-b border-[var(--color-divider-tertiary)]">
                <td className="whitespace-nowrap px-3 py-2">{formatUsDate(p.postingDate)}</td>
                <td className="px-3 py-2">{p.referenceNumber ?? ""}</td>
                <td className="px-3 py-2">{p.memo ?? ""}</td>
                <td className="px-3 py-2 text-right">{p.entryType === "DEBIT" ? money(p.amount) : ""}</td>
                <td className="px-3 py-2 text-right">{p.entryType === "CREDIT" ? money(p.amount) : ""}</td>
                <td className="px-3 py-2 text-right">{money(balance)}</td>
              </tr>
            ))}
            {lines.length > 0 ? <tr className="font-semibold"><td colSpan={5} className="px-3 py-2">Total</td><td className="px-3 py-2 text-right">{money(lines[lines.length - 1].balance)}</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AccountQuickReportPage() {
  return <Suspense fallback={null}><AccountQuickReport /></Suspense>;
}
