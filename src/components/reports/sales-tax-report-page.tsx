"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { SavedReportControls } from "@/components/reports/saved-report-controls";
import { SALES_TAX_ACCOUNT_NAME } from "@/lib/accounting/sales-tax";
import { useCompany } from "@/lib/company/company-provider";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { salesTaxSummary } from "@/lib/reports/sales-tax-report";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import type { Account, LedgerPosting } from "@/modules/accounting/domain/models";
import { useUrlState } from "@/lib/url-state";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Sales tax collected and paid over a period, what is still owed, and paying it. */
export function SalesTaxReportPage() {
  const services = useMemo(() => getServiceContainer(), []);
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [postings, setPostings] = useState<LedgerPosting[]>([]);
  const [fromDate, setFromDate] = useUrlState("from", "");
  const [toDate, setToDate] = useUrlState("to", "");
  const [paying, setPaying] = useState(false);
  const [bankId, setBankId] = useState("");
  const [amount, setAmount] = useState("");
  const [payDate, setPayDate] = useState(() => localTodayIso());
  const [saving, setSaving] = useState(false);
  const companyName = activeCompany ? activeCompany.label || activeCompany.name : "";

  const load = useCallback(() => {
    void services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
    void services.ledgerService.listPostings().then(setPostings).catch(() => setPostings([]));
  }, [services]);
  useEffect(load, [load]);

  const taxAccounts = useMemo(() => accounts.filter((a) => a.name === SALES_TAX_ACCOUNT_NAME), [accounts]);
  const report = useMemo(
    () =>
      salesTaxSummary(
        postings,
        new Set(taxAccounts.map((a) => a.id)),
        new Set(accounts.filter((a) => a.category === "INCOME" || a.category === "OTHER_INCOME").map((a) => a.id)),
        fromDate,
        toDate
      ),
    [postings, taxAccounts, accounts, fromDate, toDate]
  );
  // What is owed today, whatever period is shown: that is what a payment settles.
  const owed = useMemo(() => salesTaxSummary(postings, new Set(taxAccounts.map((a) => a.id)), new Set(), "", "").balance, [postings, taxAccounts]);
  const bankOptions = accounts.filter((a) => a.category === "BANK" && a.status === "ACTIVE").map((a) => ({ value: a.id, label: a.name }));

  const listData = (): ListData => ({
    title: "Sales Tax Report",
    columns: ["Date", "No.", "Sales", "Tax collected", "Tax paid", "Balance owed"],
    rows: report.lines.map((l) => [formatUsDate(l.date), l.number, l.sales ? money(l.sales) : "", l.collected ? money(l.collected) : "", l.paid ? money(l.paid) : "", money(l.balance)])
  });

  async function pay() {
    const value = Math.round(Number(amount) * 100) / 100;
    const account = taxAccounts[0];
    if (!account || !bankId || !payDate || !(value > 0)) return toast({ variant: "error", title: "Choose a bank account, a date and an amount above zero" });
    setSaving(true);
    try {
      const draft = await services.transactionService.createTransaction({
        type: "EXPENSE",
        transactionDate: payDate,
        payee: "Sales tax",
        memo: "Sales tax payment",
        accountLabel: account.name,
        postings: [
          { accountId: account.id, type: "DEBIT", amount: value },
          { accountId: bankId, type: "CREDIT", amount: value }
        ]
      } as never);
      await services.transactionService.postTransaction(draft.id);
      toast({ variant: "success", title: "Sales tax payment recorded" });
      setPaying(false);
      load();
    } catch (err) {
      toast({ variant: "error", title: "Could not record the payment", description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="px-8 py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          <div className="w-44"><InputField label="From" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></div>
          <div className="w-44"><InputField label="To" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SavedReportControls reportType="sales-tax" state={{ fromDate, toDate }} onRun={(saved) => { setFromDate(saved.fromDate); setToDate(saved.toDate); }} />
          <Button variant="secondary" size="sm" disabled={report.lines.length === 0} onClick={() => downloadCsv(listData(), "sales-tax")}>Export</Button>
          <Button variant="secondary" size="sm" disabled={report.lines.length === 0} onClick={() => printHtml(listPrintHtml(listData(), companyName))}>Print</Button>
          <Button variant="primary" size="sm" disabled={owed <= 0} onClick={() => { setAmount(owed.toFixed(2)); setPaying(true); }}>Pay sales tax</Button>
        </div>
      </div>

      <div className="mx-auto max-w-[900px] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5">
        <div className="mb-4 text-center">
          <h1 className="mb-1 text-[22px] font-medium text-[var(--color-text-global)]">Sales Tax Report</h1>
          <p className="text-base text-[var(--color-text-primary)]">{companyName}</p>
          <p className="text-xs text-[var(--color-icon-secondary)]">{fromDate || toDate ? `${fromDate ? formatUsDate(fromDate) : "Beginning"} - ${toDate ? formatUsDate(toDate) : "Today"}` : "All dates"}</p>
        </div>
        <dl className="mb-4 flex flex-wrap justify-center gap-8 text-center text-sm">
          {([["Owed at start", report.opening], ["Sales with tax", report.sales], ["Tax collected", report.collected], ["Tax paid", report.paid], ["Balance owed", report.balance]] as const).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-[var(--color-icon-secondary)]">{label}</dt>
              <dd className="text-lg text-[var(--color-text-global)]">{money(value)}</dd>
            </div>
          ))}
        </dl>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--color-divider-tertiary)] text-left text-xs uppercase text-[var(--color-icon-secondary)]">
              {listData().columns.map((column, index) => (
                <th key={column} className={`py-2 ${index > 1 ? "text-right" : ""}`}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.lines.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-[var(--color-text-disabled)]">No sales tax in this period.</td></tr>
            ) : (
              listData().rows.map((row, rowIndex) => (
                <tr key={report.lines[rowIndex]!.transactionId} className="border-b border-[var(--color-divider-tertiary)] text-[var(--color-text-primary)]">
                  {row.map((cell, index) => (
                    <td key={index} className={`py-2 ${index > 1 ? "text-right" : ""}`}>{cell}</td>
                  ))}
                </tr>
              ))
            )}
            {report.lines.length > 0 ? (
              <tr className="border-t-2 border-[var(--color-divider-tertiary)] font-semibold text-[var(--color-text-global)]">
                {/* RIGHTTOOL #151 Totals in Sales Tax Liability Reports */}
                <td className="py-2" colSpan={2}>Total</td>
                <td className="py-2 text-right">{money(report.sales)}</td>
                <td className="py-2 text-right">{money(report.collected)}</td>
                <td className="py-2 text-right">{money(report.paid)}</td>
                <td className="py-2 text-right">{money(report.balance)}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Modal open={paying} onClose={() => setPaying(false)} title="Pay sales tax" size="sm">
        <div className="flex flex-col gap-3">
          <Select label="Bank account" value={bankId} onChange={setBankId} options={bankOptions} placeholder="Select bank account" allowCustomValue={false} menuInPortal />
          <InputField label="Payment date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          <InputField label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPaying(false)}>Cancel</Button>
            <Button variant="primary" disabled={saving} onClick={() => void pay()}>Record payment</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
