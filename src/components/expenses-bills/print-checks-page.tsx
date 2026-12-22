"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { nextCheckNumber } from "@/lib/accounting/next-check-number";
import { checkAccountId, checkNumbers, checksPrintHtml, checksToPrint } from "@/lib/print/print-queue";
import { printHtml } from "@/lib/print/transaction-print";
import { useCheckSettings } from "@/lib/print/use-check-settings";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const amountOf = (txn: Transaction) => txn.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0);
const FIELD = "h-10 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-sm";

/** QBO's "Print checks": the checks and bill payments marked "Print later". Printing them gives each its number. */
export function PrintChecksPage() {
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const [settings] = useCheckSettings(activeCompany?.name);
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [start, setStart] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const tickPicked = useRangeSelect(() => rows.map((t) => t.id), setPicked);
  const [printed, setPrinted] = useState<{ checks: Transaction[]; numbers: string[] } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    Promise.all([services.transactionService.listTransactions(), services.accountService.listAccounts()])
      .then(([txns, all]) => {
        setTransactions(txns);
        setAccounts(all);
      })
      .catch(() => toast({ variant: "error", title: "Could not load the checks" }));
  }, [services, toast]);
  useEffect(load, [load]);

  const waiting = useMemo(() => checksToPrint(transactions ?? []), [transactions]);
  const accountIds = [...new Set(waiting.map(checkAccountId))];
  const account = accountIds.includes(accountId) ? accountId : accountIds[0] ?? "";
  const rows = waiting.filter((txn) => checkAccountId(txn) === account);
  const suggested = nextCheckNumber(
    (transactions ?? []).filter((txn) => checkAccountId(txn) === account).map((txn) => ({ transactionType: txn.type, refNumber: txn.referenceNumber, createdAt: txn.createdAt ?? "" }))
  );
  const startNumber = start || suggested;
  const chosen = rows.filter((txn) => picked.has(txn.id));
  const allPicked = rows.length > 0 && chosen.length === rows.length;

  function print() {
    if (chosen.length === 0) return toast({ variant: "error", title: "Tick at least one check" });
    if (!/^\d+$/.test(startNumber.trim())) return toast({ variant: "error", title: "Enter the number of the first check" });
    const numbers = checkNumbers(startNumber, chosen.length);
    printHtml(checksPrintHtml(chosen, numbers, accounts, activeCompany?.label || activeCompany?.name || "", settings));
    setPrinted({ checks: chosen, numbers });
  }

  async function record() {
    if (!printed) return;
    setSaving(true);
    try {
      for (const [i, txn] of printed.checks.entries()) {
        const details = { ...txn.details };
        delete details.printLater;
        await services.transactionService.updateTransaction(txn.id, {
          transactionDate: txn.transactionDate,
          referenceNumber: printed.numbers[i],
          memo: txn.memo,
          payee: txn.payee,
          accountLabel: txn.accountLabel,
          sourceAccountId: txn.sourceAccountId,
          postings: txn.postings,
          details,
          dueDate: txn.dueDate,
          paymentMethod: txn.paymentMethod
        });
      }
      toast({ variant: "success", title: "Check numbers saved" });
      setPrinted(null);
      setPicked(new Set());
      setStart("");
    } catch (err) {
      toast({ variant: "error", title: "Could not save every check number", description: err instanceof Error ? err.message : undefined });
      setPrinted(null);
    } finally {
      setSaving(false);
      load();
    }
  }

  return (
    <>
      <PageBreadcrumb section="Expenses &amp; Pay Bills" title="Print checks" />
      <h1 className={PAGE_TITLE_CLASS}>Print checks</h1>

      {transactions === null ? (
        <p className="text-sm">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm">
          No checks are waiting. Tick “Print later” on a <Link href="/check" className="text-[var(--color-link-action)] hover:underline">check</Link> or in Pay bills to add one here.
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-4">
            <label className="text-sm">
              <span className="mb-1 block">Account</span>
              <select value={account} onChange={(event) => { setAccountId(event.target.value); setPicked(new Set()); setStart(""); setPrinted(null); }} className={`${FIELD} w-[260px]`}>
                {accountIds.map((id) => <option key={id} value={id}>{accounts.find((a) => a.id === id)?.name ?? "Unknown account"}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block">Starting check no.</span>
              <input value={startNumber} inputMode="numeric" onChange={(event) => setStart(event.target.value)} className={`${FIELD} w-[160px]`} />
            </label>
            <Button variant="primary" onClick={print} disabled={chosen.length === 0 || saving}>Preview and print</Button>
          </div>

          {printed ? (
            <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-divider-tertiary)] p-4 text-sm">
              <span>Did checks {printed.numbers[0]} to {printed.numbers.at(-1)} print correctly?</span>
              <Button variant="primary" disabled={saving} onClick={() => void record()}>Yes, save the numbers</Button>
              <Button variant="secondary" disabled={saving} onClick={() => setPrinted(null)}>No, keep them waiting</Button>
            </div>
          ) : null}

          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase">
                <th className="w-10 py-2"><input type="checkbox" className="qbo-checkbox" aria-label="Select all checks" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((t) => t.id)))} /></th>
                <th className="py-2">Date</th>
                <th className="py-2">Type</th>
                <th className="py-2">Payee</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((txn) => (
                <tr key={txn.id} className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="py-2"><input type="checkbox" className="qbo-checkbox" aria-label={`Select the check to ${txn.payee ?? "no payee"}`} checked={picked.has(txn.id)} onMouseDown={keepShiftClick} onChange={(e) => tickPicked(txn.id, e.target.checked, e)} /></td>
                  <td className="py-2">{`${txn.transactionDate.slice(5, 7)}/${txn.transactionDate.slice(8, 10)}/${txn.transactionDate.slice(0, 4)}`}</td>
                  <td className="py-2">{txn.type === "BILL_PAYMENT" ? "Bill payment" : txn.type === "CHECK" ? "Check" : "Expense"}</td>
                  <td className="py-2">{txn.payee ?? ""}</td>
                  <td className="py-2 text-right">{money(amountOf(txn))}</td>
                </tr>
              ))}
              <tr className="font-semibold"><td /><td className="py-2" colSpan={3}>Selected ({chosen.length})</td><td className="py-2 text-right">{money(chosen.reduce((sum, t) => sum + amountOf(t), 0))}</td></tr>
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
