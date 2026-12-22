"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { FullScreenFormShell, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { toStatementInvoices, type SavedStatement } from "@/components/accounting/customer-statements-panel";
import { useSalesData } from "@/components/sales/use-sales-data";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { buildStatement, nextStatementNumber, owedOn, STATEMENT_TYPE_LABELS, type StatementType } from "@/lib/accounting/customer-statement";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { printHtml } from "@/lib/print/transaction-print";
import { statementHtml } from "@/lib/print/statement-print";
import { externalServices } from "@/lib/external-services";
import { isEmailAddress, sendEmail } from "@/lib/services/email-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { localTodayIso } from "@/shared/utils/date";
import type { Transaction } from "@/modules/accounting/domain/models";

const money = (v: number) => (v < 0 ? "-" : "") + Math.abs(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
const LABEL = "mb-1 block text-base text-[var(--color-text-primary)]";
const TYPE_OPTIONS: { value: StatementType; label: string }[] = [
  { value: "BALANCE_FORWARD", label: "Balance Forward" },
  { value: "OPEN_ITEM", label: "Open Item (Last 365 days)" },
  { value: "TRANSACTION", label: "Transaction Statement" }
];
type BalanceStatus = "ALL" | "OPEN" | "OVERDUE";
const STATUS_OPTIONS: { value: BalanceStatus; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "OVERDUE", label: "Overdue" }
];

function shiftIso(iso: string, days: number, months = 0) {
  const d = new Date(`${iso}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * QuickBooks' "Create statements" (/statements): pick the statement date, type and customer balance status, tick the
 * customers, and print, save or email their statements in one go. Saved statements show on each customer's Statements tab.
 */
export function CreateStatementsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const services = useMemo(() => getServiceContainer(), []);
  const { customers, invoices } = useSalesData();
  const company = activeCompany?.label || activeCompany?.name || "";
  const [saved, setSaved] = usePersistedJSON<SavedStatement[]>(activeCompany ? companyScopedKey(activeCompany.name, "customer-statements") : "newgl:phase1:pending:customer-statements", []);

  const today = localTodayIso();
  const [statementDate, setStatementDate] = useState(today);
  const [type, setType] = useState<StatementType>("BALANCE_FORWARD");
  const [status, setStatus] = useState<BalanceStatus>("OPEN");
  const [startDate, setStartDate] = useState(() => shiftIso(today, 0, -1));
  const [endDate, setEndDate] = useState(today);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    services.transactionService.listTransactions({}).then(setTxns).catch(() => setTxns([]));
  }, [services]);

  // Open Item statements always look back a year from the end date.
  const effectiveStart = type === "OPEN_ITEM" ? shiftIso(endDate, 1, -12) : startDate;

  const rows = useMemo(() => {
    return customers
      .map((customer) => {
        const mine = toStatementInvoices(invoices.filter((i) => i.customerId === customer.id), txns);
        const owed = mine.reduce((sum, i) => sum + owedOn(i, endDate), 0);
        const overdue = mine.some((i) => i.dueDate < endDate && owedOn(i, endDate) > 0);
        return { customer, mine, balance: Math.round(owed * 100) / 100, overdue, activity: mine.length > 0 };
      })
      .filter((r) => (status === "ALL" ? r.activity : status === "OPEN" ? r.balance > 0 : r.overdue))
      .sort((a, b) => a.customer.name.localeCompare(b.customer.name));
  }, [customers, invoices, txns, endDate, status]);

  // Tick everyone whenever the list changes.
  useEffect(() => {
    setTicked(new Set(rows.map((r) => r.customer.id)));
  }, [rows]);

  const chosen = rows.filter((r) => ticked.has(r.customer.id));
  const total = rows.reduce((sum, r) => sum + r.balance, 0);
  const emailOf = (id: string, fallback?: string) => (emails[id] ?? fallback ?? "").trim();
  const allTicked = rows.length > 0 && chosen.length === rows.length;

  const build = (row: (typeof rows)[number], number: string) => statementHtml(buildStatement(row.mine, type, effectiveStart, endDate), company, row.customer.name, number);

  function nothingChosen() {
    toast({ variant: "error", title: "Tick at least one customer" });
    return chosen.length === 0;
  }

  function printOrPreview() {
    if (nothingChosen()) return;
    const docs = chosen.map((row, i) => build(row, String(i + 1)));
    // One page per customer, in a single print job.
    const bodies = docs.map((d) => d.replace(/^[\s\S]*?<body>/, "").replace(/<\/body>[\s\S]*$/, ""));
    const head = docs[0].replace(/<body>[\s\S]*$/, "<body>");
    printHtml(`${head}${bodies.map((b) => `<div style="page-break-after:always">${b}</div>`).join("")}</body></html>`);
  }

  /** Records a statement for each ticked customer so it shows on their Statements tab. */
  function saveAll(): SavedStatement[] {
    const numbers = saved.map((s) => s.number);
    const made: SavedStatement[] = chosen.map((row) => {
      const number = nextStatementNumber(numbers);
      numbers.push(number);
      return { id: crypto.randomUUID(), number, customerId: row.customer.id, createdOn: statementDate, startDate: effectiveStart, endDate, type };
    });
    setSaved([...saved, ...made]);
    return made;
  }

  function save(after: "stay" | "close") {
    if (nothingChosen()) return;
    const made = saveAll();
    toast({ variant: "success", title: `${made.length} statement${made.length === 1 ? "" : "s"} saved` });
    if (after === "close") leaveFormPage(router);
  }

  async function saveAndSend(after: "stay" | "close") {
    if (nothingChosen()) return;
    const missing = chosen.filter((r) => !isEmailAddress(emailOf(r.customer.id, r.customer.email)));
    if (missing.length) return toast({ variant: "error", title: "Add a valid email address first", description: missing.map((r) => r.customer.name).join(", ") });
    setBusy(true);
    const made = saveAll();
    let sent = 0;
    const failed: string[] = [];
    for (const [index, row] of chosen.entries()) {
      try {
        await sendEmail({ kind: "STATEMENT", relatedId: made[index].id, to: [emailOf(row.customer.id, row.customer.email)], subject: `Statement from ${company}`, message: `Hi ${row.customer.name},\n\nYour statement is below.\n\nThank you for your business.`, html: build(row, made[index].number) });
        sent += 1;
      } catch {
        failed.push(row.customer.name);
      }
    }
    setBusy(false);
    toast(failed.length ? { variant: "error", title: `Sent ${sent}, could not send to ${failed.join(", ")}`, description: "The statements were saved. Check the email settings." } : { variant: "success", title: `${sent} statement${sent === 1 ? "" : "s"} sent` });
    if (after === "close" && !failed.length) leaveFormPage(router);
  }

  const footer = (
    <>
      <button type="button" onClick={() => leaveFormPage(router)} className="text-lg text-[#0b5d4b] hover:underline dark:text-[var(--color-link-action)]">Cancel</button>
      <button type="button" onClick={printOrPreview} className="text-lg text-[#0b5d4b] hover:underline dark:text-[var(--color-link-action)]">Print or Preview</button>
      <div className="flex items-center gap-3">
        <Button variant="secondary" disabled={busy} onClick={() => save("stay")}>Save</Button>
        {externalServices.email ? (
          <div className="inline-flex">
            <Button variant="primary" className="!rounded-r-none" disabled={busy} onClick={() => void saveAndSend("stay")}>{busy ? "Sending..." : "Save and send"}</Button>
            <DropdownMenu align="right" items={[{ label: "Save and close", onSelect: () => save("close") }]} trigger={(props) => <Button {...props} variant="primary" aria-label="More save options" className="!min-w-0 !rounded-l-none border-l border-l-white/30 px-2">▾</Button>} />
          </div>
        ) : (
          <div className="inline-flex">
            <Button variant="primary" className="!rounded-r-none" disabled={busy} onClick={() => save("close")}>Save and close</Button>
            <DropdownMenu align="right" items={[{ label: "Save and send (email isn't switched on yet)", onSelect: () => undefined, disabled: true }]} trigger={(props) => <Button {...props} variant="primary" aria-label="More save options" className="!min-w-0 !rounded-l-none border-l border-l-white/30 px-2">▾</Button>} />
          </div>
        )}
      </div>
    </>
  );

  return (
    <FullScreenFormShell title="Create statements" onClose={() => leaveFormPage(router)} hideSettings hideTools footer={footer}>
      <div className="px-12 pb-10 pt-8">
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div>
            <div className="flex flex-wrap gap-8">
              <div className="w-[340px]">
                <label className={LABEL} htmlFor="st-date">Statement date</label>
                <DateField id="st-date" value={statementDate} onChange={setStatementDate} />
              </div>
              <div className="w-[340px]">
                <Select label="Statement type" value={type} onChange={(v) => setType(v as StatementType)} options={TYPE_OPTIONS} placeholder="" allowCustomValue={false} />
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-8">
              <div className="relative w-[340px]">
                {hint ? (
                  <div role="tooltip" className="absolute bottom-full left-0 z-20 mb-2 w-[360px] rounded-lg bg-[#262a2e] p-5 text-white shadow-lg">
                    <button type="button" aria-label="Close" onClick={() => setHint(false)} className="absolute right-3 top-3"><X className="h-4 w-4" aria-hidden="true" /></button>
                    <p className="text-lg font-semibold">Customer balance status</p>
                    <p className="mt-2 text-base">This refers to a customer&apos;s balance: open, overdue, or all (which can include credit memos).</p>
                  </div>
                ) : null}
                <button type="button" onClick={() => setHint((v) => !v)} className={`${LABEL} underline decoration-dotted underline-offset-4`}>Customer balance status</button>
                <Select label="" value={status} onChange={(v) => setStatus(v as BalanceStatus)} options={STATUS_OPTIONS} placeholder="" allowCustomValue={false} />
              </div>
              <div className="w-[340px]">
                <label className={LABEL} htmlFor="st-start">Start date</label>
                <DateField id="st-start" value={effectiveStart} onChange={(v) => { if (type !== "OPEN_ITEM") setStartDate(v); }} disabled={type === "OPEN_ITEM"} />
              </div>
              <div className="w-[340px]">
                <label className={LABEL} htmlFor="st-end">End date</label>
                <DateField id="st-end" value={endDate} onChange={setEndDate} />
              </div>
            </div>
          </div>
          <div className="text-right text-[var(--color-text-primary)]">
            <p className="text-lg">Total balance from {rows.length} customers</p>
            <p className="text-6xl font-semibold text-[var(--color-text-global)]">{money(total)}</p>
          </div>
        </div>

        <table className="mt-8 w-full border-collapse text-left text-base">
          <thead>
            <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-[var(--color-text-global)]">
              <th className="w-16 py-4"><input type="checkbox" aria-label="Select all" checked={allTicked} onChange={(e) => setTicked(e.target.checked ? new Set(rows.map((r) => r.customer.id)) : new Set())} className="h-5 w-5 accent-[#2d6b5a]" /></th>
              <th className="w-[28%] py-4 font-semibold">Recipients</th>
              <th className="py-4 font-semibold">Email Address</th>
              <th className="w-[20%] py-4 font-semibold">Balance</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={4} className="py-10 text-center text-[var(--color-text-primary)]">No customers match these settings.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.customer.id} className={`border-b border-[var(--color-divider-tertiary)] ${ticked.has(r.customer.id) ? "bg-[var(--color-container-background-accent)]" : ""}`}>
                <td className="py-4"><input type="checkbox" aria-label={`Select ${r.customer.name}`} checked={ticked.has(r.customer.id)} onChange={(e) => setTicked((cur) => { const next = new Set(cur); if (e.target.checked) next.add(r.customer.id); else next.delete(r.customer.id); return next; })} className="h-5 w-5 accent-[#2d6b5a]" /></td>
                <td className="py-4 text-[var(--color-text-primary)]">{r.customer.name}</td>
                <td className="py-4 pr-8"><input aria-label={`${r.customer.name} email`} value={emails[r.customer.id] ?? r.customer.email ?? ""} onChange={(e) => setEmails({ ...emails, [r.customer.id]: e.target.value })} className="h-12 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-3" /></td>
                <td className="py-4 text-[var(--color-text-primary)]">{money(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-6 text-sm text-[var(--color-text-primary)]">Statement type: {STATEMENT_TYPE_LABELS[type]}. Saved statements show on each customer&apos;s Statements tab.</p>
      </div>
    </FullScreenFormShell>
  );
}
