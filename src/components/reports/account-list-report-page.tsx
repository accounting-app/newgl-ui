"use client";

import { SavedReportControls } from "@/components/reports/saved-report-controls";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { REPORT_NAV_ITEMS } from "@/constants/reports";
import { accountListRows } from "@/lib/accounting/account-list";
import { useCompany } from "@/lib/company/company-provider";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";

const money = (value: number | null) => (value === null ? "" : value.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const COLUMNS = ["Account name", "Type", "Detail type", "Description", "Total balance"];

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

  const rows = useMemo(() => accountListRows(accounts ?? []), [accounts]);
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
        <SavedReportControls reportType="account-list" />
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
