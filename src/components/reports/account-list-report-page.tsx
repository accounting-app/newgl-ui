"use client";

import { SavedReportControls } from "@/components/reports/saved-report-controls";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { REPORT_NAV_ITEMS } from "@/constants/reports";
import { accountListRows, viewAccountList, DEFAULT_ACCOUNT_LIST_VIEW, type AccountListView } from "@/lib/accounting/account-list";
import { useCompany } from "@/lib/company/company-provider";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";

const money = (value: number | null) => (value === null ? "" : value.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const COLUMNS = ["Account name", "Type", "Detail type", "Description", "Total balance"];
const SELECT = "h-9 min-w-[11rem] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-2 text-sm text-[var(--color-text-primary)]";

export function AccountListReportPage() {
  const services = useMemo(() => getServiceContainer(), []);
  const { activeCompany } = useCompany();
  // The friendly name, as in the company picker; `name` is the internal one.
  const companyName = activeCompany ? activeCompany.label || activeCompany.name : "";
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setFailed(true));
  }, [services]);

  const [view, setView] = useState<AccountListView>(DEFAULT_ACCOUNT_LIST_VIEW);
  const allRows = useMemo(() => accountListRows(accounts ?? []), [accounts]);
  const rows = useMemo(() => viewAccountList(allRows, view), [allRows, view]);
  const categories = useMemo(() => [...new Set(allRows.map((row) => row.account.category))], [allRows]);
  const listData = (): ListData => ({
    title: "Account List",
    columns: COLUMNS,
    rows: rows.map(({ account, balance }) => [account.name, ACCOUNT_CATEGORY_LABELS[account.category], account.subtype ?? "", account.description ?? "", money(balance)])
  });

  return (
    <div className="px-8 py-6">
      <nav className="mb-3 text-xs">
        <Link href="/reports" className="text-[var(--color-qbo-link)] hover:underline">Standard Reports</Link>
      </nav>
      <div role="tablist" aria-label="Report type" className="mb-6 flex items-center gap-1 border-b border-[var(--color-divider-tertiary)]">
        {REPORT_NAV_ITEMS.map((item) => {
          const active = item.type === "account_list";
          return (
            <Link
              key={item.type}
              href={item.href}
              role="tab"
              aria-selected={active}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-medium ${
                active ? "border-[var(--color-ui-primary)] text-[var(--color-text-primary)]" : "border-transparent text-[var(--color-icon-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-start justify-end gap-2">
        <div className="mr-auto flex flex-wrap items-end gap-3 print:hidden">
          <label className="flex flex-col gap-1 text-xs text-[var(--color-icon-secondary)]">
            Account type
            <select value={view.category} onChange={(event) => setView((current) => ({ ...current, category: event.target.value }))} className={SELECT}>
              <option value="">All types</option>
              {categories.map((category) => <option key={category} value={category}>{ACCOUNT_CATEGORY_LABELS[category]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-[var(--color-icon-secondary)]">
            Sort by
            <select value={view.sort} onChange={(event) => setView((current) => ({ ...current, sort: event.target.value as AccountListView["sort"] }))} className={SELECT}>
              <option value="chart">Default</option>
              <option value="name">Name</option>
              <option value="balance">Balance</option>
            </select>
          </label>
        </div>
        <SavedReportControls reportType="account-list" state={view} onRun={(saved) => setView({ ...DEFAULT_ACCOUNT_LIST_VIEW, ...saved })} />
        <Button variant="secondary" size="sm" disabled={rows.length === 0} onClick={() => downloadCsv(listData(), "account-list")}>Export</Button>
        <Button variant="secondary" size="sm" disabled={rows.length === 0 || !companyName} onClick={() => printHtml(listPrintHtml(listData(), companyName))}>Print</Button>
      </div>

      <div className="mx-auto max-w-[1000px] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5">
        <div className="mb-4 text-center">
          <h1 className="mb-1 text-[22px] font-medium text-[var(--color-text-global)]">Account List</h1>
          <p className="text-base text-[var(--color-text-primary)]">{companyName}</p>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left">
              {COLUMNS.map((column) => <th key={column} className={`px-3 py-2 ${column === "Total balance" ? "text-right" : ""}`}>{column}</th>)}
            </tr>
          </thead>
          <tbody>
            {failed || accounts === null || rows.length === 0 ? (
              <tr><td colSpan={COLUMNS.length} className="px-3 py-8 text-center">{failed ? "The accounts couldn't be loaded. Refresh to try again." : accounts === null ? "Loading…" : "There are no accounts yet."}</td></tr>
            ) : rows.map(({ account, balance }) => (
              <tr key={account.id} className="border-b border-[var(--color-divider-tertiary)]">
                <td className="px-3 py-2">{account.name}</td>
                <td className="px-3 py-2">{ACCOUNT_CATEGORY_LABELS[account.category]}</td>
                <td className="px-3 py-2">{account.subtype ?? ""}</td>
                <td className="px-3 py-2">{account.description ?? ""}</td>
                <td className="px-3 py-2 text-right">{money(balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
