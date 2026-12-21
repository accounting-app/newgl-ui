"use client";

import { useEffect, useMemo, useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { debtSchedule, monthlyPayment } from "@/lib/accounting/debt-schedule";
import { updateBody } from "@/lib/accounting/find-replace";
import { downloadCsv } from "@/lib/export/list-export";
import { useCustomers } from "@/lib/hooks/use-customers";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { listInvoices, type Invoice } from "@/lib/services/invoices-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { localTodayIso } from "@/shared/utils/date";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const show = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const TABS = [["debt", "Debt schedule"], ["collections", "Collections"], ["accruals", "Accruals"], ["jenums", "Journal numbers"]] as const;
type Tab = (typeof TABS)[number][0];

/** RightTool SuperTools that work on data we already keep: Business Debt Schedule, Collections Manager, Accruals Manager and the JE Num Editor. */
export function AccountantToolsPage() {
  const [tab, setTab] = useState<Tab>("debt");
  return (
    <div className="px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-4`}>Accountant tools</h1>
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map(([v, l]) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => setTab(v)} className={`rounded-full border px-4 py-1.5 text-sm ${tab === v ? "border-[var(--color-qbo-green)] bg-[var(--color-container-background-secondary)] font-medium text-[var(--color-text-global)]" : "border-[var(--color-divider-tertiary)] text-[var(--color-text-primary)]"}`}>{l}</button>)}
      </div>
      {tab === "debt" ? <Debt /> : tab === "collections" ? <Collections /> : tab === "accruals" ? <Accruals /> : <JeNumbers />}
    </div>
  );
}

function Debt() {
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("");
  const [months, setMonths] = useState("");
  const [first, setFirst] = useState(() => localTodayIso());
  const p = Number(amount), r = Number(rate), m = Math.floor(Number(months));
  const ok = p > 0 && r >= 0 && m > 0 && m <= 600;
  const rows = useMemo(() => (ok ? debtSchedule(p, r, m, first) : []), [ok, p, r, m, first]);
  const interest = rows.reduce((s, x) => s + x.interest, 0);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="w-40"><InputField label="Amount borrowed" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="w-32"><InputField label="Yearly rate (%)" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
        <div className="w-32"><InputField label="Months" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">First payment</label><DateField value={first} onChange={setFirst} /></div>
        <Button variant="secondary" disabled={!ok} onClick={() => downloadCsv({ title: "Debt schedule", columns: ["#", "Date", "Payment", "Interest", "Principal", "Balance"], rows: rows.map((x) => [String(x.n), x.date, x.payment.toFixed(2), x.interest.toFixed(2), x.principal.toFixed(2), x.balance.toFixed(2)]) }, "debt-schedule")}>Export CSV</Button>
      </div>
      {ok ? <p className="mb-3 text-sm">Monthly payment <strong>{money(monthlyPayment(p, r, m))}</strong>, total interest <strong>{money(interest)}</strong>.</p> : <p className="mb-3 text-sm text-[var(--color-text-primary)]">Enter the loan to see its month-by-month schedule.</p>}
      {rows.length > 0 ? (
        <table className="w-full max-w-3xl text-sm">
          <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-2">#</th><th>Date</th><th className="text-right">Payment</th><th className="text-right">Interest</th><th className="text-right">Principal</th><th className="text-right">Balance</th></tr></thead>
          <tbody>{rows.map((x) => <tr key={x.n} className="border-b border-[var(--color-divider-tertiary)]"><td className="py-1.5">{x.n}</td><td>{show(x.date)}</td><td className="text-right">{money(x.payment)}</td><td className="text-right">{money(x.interest)}</td><td className="text-right">{money(x.principal)}</td><td className="text-right">{money(x.balance)}</td></tr>)}</tbody>
        </table>
      ) : null}
    </div>
  );
}

function Collections() {
  const { activeCompany } = useCompany();
  const { items: customers } = useCustomers();
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [notes, setNotes] = usePersistedJSON<Record<string, { text: string; on: string }>>(activeCompany ? companyScopedKey(activeCompany.name, "collections-notes") : "newgl:phase1:pending:collections-notes", {});
  useEffect(() => { listInvoices().then(setInvoices).catch(() => setInvoices([])); }, []);
  const today = localTodayIso();
  const days = (iso: string) => Math.round((Date.parse(`${today}T00:00:00`) - Date.parse(`${iso}T00:00:00`)) / 86_400_000);
  const rows = useMemo(() => {
    const by = new Map<string, { id: string; owed: number; oldest: number; count: number }>();
    for (const i of invoices ?? []) {
      if (i.status !== "OPEN" || i.openBalance <= 0 || i.dueDate >= today) continue;
      const cur = by.get(i.customerId) ?? { id: i.customerId, owed: 0, oldest: 0, count: 0 };
      cur.owed += i.openBalance; cur.count += 1; cur.oldest = Math.max(cur.oldest, days(i.dueDate));
      by.set(i.customerId, cur);
    }
    return [...by.values()].sort((a, b) => b.owed - a.owed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, today]);
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "";
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Customers with invoices past due, biggest balance first. Add a note when you chase them; it is saved in this browser.</p>
      <table className="w-full max-w-5xl text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-2">Customer</th><th className="text-right">Past due</th><th className="text-right">Invoices</th><th className="text-right">Oldest (days)</th><th className="pl-4">Last note</th><th /></tr></thead>
        <tbody>
          {invoices === null ? <tr><td colSpan={6} className="py-8 text-center">Loading…</td></tr> : rows.length === 0 ? <tr><td colSpan={6} className="py-8 text-center text-[var(--color-text-primary)]">Nothing is past due.</td></tr> : rows.map((r) => (
            <tr key={r.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="py-2 font-medium">{name(r.id)}</td><td className="text-right">{money(r.owed)}</td><td className="text-right">{r.count}</td><td className="text-right">{r.oldest}</td>
              <td className="pl-4 text-[var(--color-text-primary)]">{notes[r.id] ? `${notes[r.id]!.text} (${show(notes[r.id]!.on)})` : ""}</td>
              <td className="text-right"><button type="button" onClick={() => { const text = window.prompt(`Note for ${name(r.id)}`, notes[r.id]?.text ?? "")?.trim(); if (text) setNotes({ ...notes, [r.id]: { text, on: today } }); }} className="text-[var(--color-link-action)] hover:underline">Add note</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Accruals() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [expense, setExpense] = useState("");
  const [liability, setLiability] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => localTodayIso());
  const [reverseOn, setReverseOn] = useState("");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([])); }, []);
  const opts = (cats: string[]) => accounts.filter((a) => a.status === "ACTIVE" && cats.includes(a.category)).sort((a, b) => a.name.localeCompare(b.name)).map((a) => ({ value: a.id, label: a.name }));
  const ok = expense && liability && Number(amount) > 0 && date;
  async function post() {
    setBusy(true);
    try {
      const svc = getServiceContainer().transactionService;
      const a = Number(amount);
      const make = async (d: string, m: string, dr: string, cr: string) => { const t = await svc.createTransaction({ type: "JOURNAL_ENTRY", transactionDate: d, memo: m, accountLabel: "Split", postings: [{ accountId: dr, type: "DEBIT", amount: a }, { accountId: cr, type: "CREDIT", amount: a }] } as never); await svc.postTransaction(t.id); };
      await make(date, memo || "Accrual", expense, liability);
      if (reverseOn) await make(reverseOn, `Reversal of accrual${memo ? `: ${memo}` : ""}`, liability, expense);
      toast({ variant: "success", title: reverseOn ? "Accrual and its reversal posted" : "Accrual posted" });
      setAmount(""); setMemo("");
    } catch (err) {
      toast({ variant: "error", title: "Could not post", description: err instanceof Error ? err.message : undefined });
    } finally { setBusy(false); }
  }
  return (
    <div className="max-w-3xl">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Books an expense you owe but haven&apos;t been billed for, and optionally posts the reversing entry on a later date.</p>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <Select label="Expense account (debit)" value={expense} onChange={setExpense} options={opts(["EXPENSE", "OTHER_EXPENSE"])} placeholder="Choose" allowCustomValue={false} menuInPortal />
        <Select label="Accrued liability (credit)" value={liability} onChange={setLiability} options={opts(["OTHER_CURRENT_LIABILITY", "ACCOUNTS_PAYABLE", "LONG_TERM_LIABILITY"])} placeholder="Choose" allowCustomValue={false} menuInPortal />
        <InputField label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <InputField label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
        <div><label className="mb-1 block text-sm text-[var(--color-text-primary)]">Accrual date</label><DateField value={date} onChange={setDate} /></div>
        <div><label className="mb-1 block text-sm text-[var(--color-text-primary)]">Reverse on (optional)</label><DateField value={reverseOn} onChange={setReverseOn} /></div>
      </div>
      <Button variant="primary" disabled={!ok || busy} onClick={() => void post()}>{busy ? "Posting..." : "Post accrual"}</Button>
    </div>
  );
}

function JeNumbers() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [start, setStart] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => getServiceContainer().transactionService.listTransactions({ status: "POSTED" }).then((all) => { setRows(all.filter((t) => t.type === "JOURNAL_ENTRY" && !t.reversedAt).sort((a, b) => a.transactionDate.localeCompare(b.transactionDate))); setValues({}); }).catch(() => setRows([]));
  useEffect(() => { void load(); }, []);
  const changed = (rows ?? []).filter((t) => values[t.id] !== undefined && values[t.id] !== (t.referenceNumber ?? ""));
  function numberAll() { const n = Number(start); if (!Number.isFinite(n) || !rows) return; setValues(Object.fromEntries(rows.map((t, i) => [t.id, String(n + i)]))); }
  async function save() {
    setBusy(true);
    let done = 0;
    for (const t of changed) { try { await getServiceContainer().transactionService.updateTransaction(t.id, { ...updateBody(t, []), referenceNumber: values[t.id] || undefined } as never); done += 1; } catch { /* counted below */ } }
    setBusy(false);
    toast(done === changed.length ? { variant: "success", title: `${done} numbers saved` } : { variant: "error", title: `Saved ${done} of ${changed.length}` });
    await load();
  }
  return (
    <div className="max-w-4xl">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Edit the number of journal entries in bulk. Only the number changes, never the amounts.</p>
      <div className="mb-3 flex items-end gap-3"><div className="w-40"><InputField label="Number all from" inputMode="numeric" value={start} onChange={(e) => setStart(e.target.value)} /></div><Button variant="secondary" disabled={!start} onClick={numberAll}>Fill in order by date</Button><Button variant="primary" disabled={changed.length === 0 || busy} onClick={() => void save()}>{busy ? "Saving..." : `Save ${changed.length} change${changed.length === 1 ? "" : "s"}`}</Button></div>
      <table className="w-full text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-2">Date</th><th>Memo</th><th className="w-40">Number</th></tr></thead>
        <tbody>
          {rows === null ? <tr><td colSpan={3} className="py-8 text-center">Loading…</td></tr> : rows.length === 0 ? <tr><td colSpan={3} className="py-8 text-center text-[var(--color-text-primary)]">No journal entries.</td></tr> : rows.map((t) => (
            <tr key={t.id} className="border-b border-[var(--color-divider-tertiary)]"><td className="py-1.5">{show(t.transactionDate)}</td><td className="truncate">{t.memo ?? ""}</td><td className="py-1"><input aria-label="Journal number" value={values[t.id] ?? t.referenceNumber ?? ""} onChange={(e) => setValues({ ...values, [t.id]: e.target.value })} className="h-8 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" /></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
