"use client";

import Link from "next/link";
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
import { parseTrialBalance } from "@/lib/accounting/adjustments";
import { planLineBatch, type BatchItem } from "@/lib/accounting/line-batch";
import { downloadCsv } from "@/lib/export/list-export";
import { useVendors } from "@/lib/hooks/use-vendors";
import { useCustomers } from "@/lib/hooks/use-customers";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { listInvoices, type Invoice } from "@/lib/services/invoices-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { localTodayIso } from "@/shared/utils/date";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const show = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const TABS = [["debt", "Debt schedule"], ["collections", "Collections"], ["accruals", "Accruals"], ["jenums", "Journal numbers"], ["status", "Customer and vendor status"], ["lines", "Line batcher"], ["tb", "Trial balance import"], ["audit", "Audit log"]] as const;
type Tab = (typeof TABS)[number][0];

// RIGHTTOOL #229 Accruals Manager
// RIGHTTOOL #232 Business Debt Schedule Manager
// RIGHTTOOL #233 Collections Manager
// RIGHTTOOL #240 JE Num Editor
/** RightTool SuperTools that work on data we already keep: Business Debt Schedule, Collections Manager, Accruals Manager and the JE Num Editor. */
export function AccountantToolsPage() {
  const [tab, setTab] = useState<Tab>("debt");
  return (
    <div className="px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-2`}>Accountant tools</h1>
      <nav aria-label="More tools" className="mb-4 flex flex-wrap gap-4 text-sm">
        {[["/find-replace", "Find and replace"], ["/adjustments", "Adjustment tools"], ["/coi", "Vendor certificates"], ["/backup", "Backup"]].map(([href, label]) => (
          <Link key={href} href={href} className="text-[var(--color-link-action)] hover:underline">{label}</Link>
        ))}
      </nav>
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map(([v, l]) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => setTab(v)} className={`rounded-full border px-4 py-1.5 text-sm ${tab === v ? "border-[var(--color-qbo-green)] bg-[var(--color-container-background-secondary)] font-medium text-[var(--color-text-global)]" : "border-[var(--color-divider-tertiary)] text-[var(--color-text-primary)]"}`}>{l}</button>)}
      </div>
      {tab === "debt" ? <Debt /> : tab === "collections" ? <Collections /> : tab === "accruals" ? <Accruals /> : tab === "status" ? <ContactStatus /> : tab === "lines" ? <LineBatcher /> : tab === "tb" ? <TrialBalanceImport /> : tab === "audit" ? <AuditLog /> : <JeNumbers />}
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

// RIGHTTOOL #243 Edit Vendors Status
// RIGHTTOOL #244 Edit Customers Status
/** RightTool's Edit Customers Status and Edit Vendors Status: make many active or inactive in one go. */
function ContactStatus() {
  const { toast } = useToast();
  const customers = useCustomers();
  const vendors = useVendors();
  const [kind, setKind] = useState<"customers" | "vendors">("customers");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");
  const list = (kind === "customers" ? customers.items : vendors.items).filter((c) => show === "ALL" || c.status === show);
  async function apply(status: "ACTIVE" | "ARCHIVED") {
    setBusy(true);
    let done = 0;
    for (const id of ticked) { try { if (kind === "customers") await customers.update(id, { status }); else await vendors.update(id, { status }); done += 1; } catch { /* counted below */ } }
    setBusy(false);
    toast(done === ticked.size ? { variant: "success", title: `${done} made ${status === "ACTIVE" ? "active" : "inactive"}` } : { variant: "error", title: `${done} of ${ticked.size} done` });
    setTicked(new Set());
  }
  return (
    <div className="max-w-3xl">
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        {(["customers", "vendors"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setTicked(new Set()); }} className={`rounded-full border px-3 py-1 ${kind === k ? "border-[var(--color-qbo-green)] font-medium" : "border-[var(--color-divider-tertiary)]"}`}>{k === "customers" ? "Customers" : "Vendors"}</button>)}
        <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as typeof show)} className="h-8 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2"><option value="ALL">All</option><option value="ACTIVE">Active</option><option value="ARCHIVED">Inactive</option></select>
        {ticked.size > 0 ? <><span className="font-medium">{ticked.size} selected</span><Button size="sm" variant="secondary" disabled={busy} onClick={() => void apply("ARCHIVED")}>Make inactive</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => void apply("ACTIVE")}>Make active</Button></> : null}
      </div>
      <table className="w-full text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="w-8 py-2"><input type="checkbox" aria-label="Select all" checked={list.length > 0 && list.every((c) => ticked.has(c.id))} onChange={(e) => setTicked(e.target.checked ? new Set(list.map((c) => c.id)) : new Set())} /></th><th>Name</th><th>Status</th></tr></thead>
        <tbody>{list.map((c) => <tr key={c.id} className="border-b border-[var(--color-divider-tertiary)]"><td className="py-1.5"><input type="checkbox" aria-label={`Select ${c.name}`} checked={ticked.has(c.id)} onChange={() => setTicked((cur) => { const n = new Set(cur); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} /></td><td>{c.name}</td><td>{c.status === "ACTIVE" ? "Active" : "Inactive"}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

type UndoBatch = { at: string; items: { id: string; before: Transaction["postings"] }[] };

// RIGHTTOOL #236 SuperBatch Transactions
// RIGHTTOOL #262 Transaction Line Batcher
/** RightTool SuperBatch / Transaction Line Batcher: change the account, class or location on matching lines of posted transactions. Preview first; the last batch can be undone. */
function LineBatcher() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [payee, setPayee] = useState("");
  const [onlyAccount, setOnlyAccount] = useState("");
  const [newAccount, setNewAccount] = useState("");
  const [newClass, setNewClass] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = usePersistedJSON<UndoBatch | null>(activeCompany ? companyScopedKey(activeCompany.name, "line-batch-undo") : "newgl:phase1:pending:line-batch-undo", null);
  const load = () => getServiceContainer().transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([]));
  useEffect(() => { void load(); getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([])); }, []);
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  const opts = accounts.filter((a) => a.status === "ACTIVE").sort((a, b) => a.name.localeCompare(b.name)).map((a) => ({ value: a.id, label: a.name }));
  const plan: BatchItem[] = useMemo(() => planLineBatch(txns, { from: from || undefined, to: to || undefined, payee, accountId: onlyAccount || undefined }, { accountId: newAccount || undefined, className: newClass.trim() ? newClass.trim() : undefined, location: newLocation.trim() ? newLocation.trim() : undefined }), [txns, from, to, payee, onlyAccount, newAccount, newClass, newLocation]);
  const chosen = plan.filter((p) => !skipped.has(p.transactionId));
  async function run(items: { id: string; postings: Transaction["postings"] }[], record: boolean) {
    setBusy(true);
    const svc = getServiceContainer().transactionService;
    const saved: UndoBatch["items"] = [];
    let done = 0;
    for (const it of items) {
      const t = txns.find((x) => x.id === it.id);
      if (!t) continue;
      try { await svc.updateTransaction(it.id, { ...updateBody(t, []), postings: it.postings } as never); saved.push({ id: it.id, before: t.postings }); done += 1; } catch { /* counted below */ }
    }
    setBusy(false);
    if (record) setUndo({ at: new Date().toISOString(), items: saved }); else setUndo(null);
    toast(done === items.length ? { variant: "success", title: `${done} transaction${done === 1 ? "" : "s"} ${record ? "changed" : "restored"}` } : { variant: "error", title: `${done} of ${items.length} done` });
    setSkipped(new Set());
    await load();
  }
  const apply = () => { if (window.confirm(`Change the lines of ${chosen.length} posted transaction${chosen.length === 1 ? "" : "s"}? You can undo this batch afterwards from this page.`)) void run(chosen.map((p) => ({ id: p.transactionId, postings: p.after })), true); };
  return (
    <div className="max-w-5xl">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Change the account, class or location on lines of posted transactions in place. Amounts never change. Look at the list, untick any you don&apos;t want, then apply. The last batch can be undone.</p>
      <div className="mb-3 grid grid-cols-4 gap-3">
        <div><label className="mb-1 block text-sm">From</label><DateField value={from} onChange={setFrom} /></div>
        <div><label className="mb-1 block text-sm">To</label><DateField value={to} onChange={setTo} /></div>
        <InputField label="Payee contains" value={payee} onChange={(e) => setPayee(e.target.value)} />
        <Select label="Only lines on account" value={onlyAccount} onChange={setOnlyAccount} options={opts} placeholder="Any account" allowCustomValue={false} menuInPortal />
        <Select label="Move them to account" value={newAccount} onChange={setNewAccount} options={opts} placeholder="No change" allowCustomValue={false} menuInPortal />
        <InputField label="Set class to" value={newClass} onChange={(e) => setNewClass(e.target.value)} />
        <InputField label="Set location to" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} />
      </div>
      <div className="mb-3 flex items-center gap-3">
        <Button variant="primary" disabled={chosen.length === 0 || busy} onClick={apply}>{busy ? "Working..." : `Apply to ${chosen.length}`}</Button>
        {undo && undo.items.length > 0 ? <Button variant="secondary" disabled={busy} onClick={() => void run(undo.items.map((i) => ({ id: i.id, postings: i.before })), false)}>Undo last batch ({undo.items.length})</Button> : null}
      </div>
      <table className="w-full text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="w-8 py-2"><input type="checkbox" aria-label="Select all" checked={plan.length > 0 && chosen.length === plan.length} onChange={(e) => setSkipped(e.target.checked ? new Set() : new Set(plan.map((p) => p.transactionId)))} /></th><th>Date</th><th>Payee</th><th>Lines</th><th>Now</th><th>Will be</th></tr></thead>
        <tbody>
          {plan.length === 0 ? <tr><td colSpan={6} className="py-8 text-center text-[var(--color-text-primary)]">Choose what to change and which transactions to look at.</td></tr> : plan.slice(0, 200).map((p) => {
            const i = p.before.findIndex((b, k) => JSON.stringify(b) !== JSON.stringify(p.after[k]));
            const d = (x?: Transaction["postings"][number]) => (x ? `${name(x.accountId)}${x.details?.class ? ` / ${x.details.class}` : ""}${x.details?.location ? ` / ${x.details.location}` : ""}` : "");
            return <tr key={p.transactionId} className="border-b border-[var(--color-divider-tertiary)]"><td className="py-1.5"><input type="checkbox" aria-label="Apply to this one" checked={!skipped.has(p.transactionId)} onChange={() => setSkipped((cur) => { const n = new Set(cur); if (n.has(p.transactionId)) n.delete(p.transactionId); else n.add(p.transactionId); return n; })} /></td><td>{show(p.date)}</td><td>{p.payee}</td><td>{p.lines}</td><td>{d(p.before[i])}</td><td>{d(p.after[i])}</td></tr>;
          })}
        </tbody>
      </table>
      {plan.length > 200 ? <p className="mt-2 text-sm text-[var(--color-text-primary)]">Showing the first 200 of {plan.length}. All of them are applied.</p> : null}
    </div>
  );
}

// RIGHTTOOL #217 Trial Balance Injector
/** RightTool's Trial Balance Injector: paste a trial balance (Account, Debit, Credit) and post it as one journal entry; the difference goes to the equity account you choose. */
function TrialBalanceImport() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [text, setText] = useState("");
  const [offset, setOffset] = useState("");
  const [date, setDate] = useState(() => localTodayIso());
  const [busy, setBusy] = useState(false);
  useEffect(() => { getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([])); }, []);
  const equity = accounts.filter((a) => a.status === "ACTIVE" && a.category === "EQUITY").map((a) => ({ value: a.id, label: a.name }));
  useEffect(() => { if (!offset) { const o = accounts.find((a) => a.category === "EQUITY" && /opening balance/i.test(a.name)); if (o) setOffset(o.id); } }, [accounts, offset]);
  const result = useMemo(() => (offset && text.trim() ? parseTrialBalance(text, accounts.filter((a) => a.status === "ACTIVE"), offset) : null), [text, accounts, offset]);
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  async function post() {
    if (!result || result.postings.length < 2) return;
    setBusy(true);
    try {
      const svc = getServiceContainer().transactionService;
      const t = await svc.createTransaction({ type: "JOURNAL_ENTRY", transactionDate: date, memo: "Trial balance import", accountLabel: "Split", postings: result.postings } as never);
      await svc.postTransaction(t.id);
      toast({ variant: "success", title: "Journal entry posted" });
      setText("");
    } catch (err) { toast({ variant: "error", title: "Could not post", description: err instanceof Error ? err.message : undefined }); }
    finally { setBusy(false); }
  }
  return (
    <div className="max-w-3xl">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Paste a trial balance with the columns Account, Debit, Credit (copied from a spreadsheet or a CSV). Accounts are matched by name. Check the entry below before you post it.</p>
      <textarea aria-label="Trial balance" value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={"Account\tDebit\tCredit\nCash\t1000\t\nBank Loan\t\t400"} className="mb-3 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent p-2 font-mono text-sm" />
      <div className="mb-3 flex flex-wrap items-end gap-4">
        <div className="w-72"><Select label="Difference goes to" value={offset} onChange={setOffset} options={equity} placeholder="Equity account" allowCustomValue={false} menuInPortal /></div>
        <div className="w-44"><label className="mb-1 block text-sm">Journal date</label><DateField value={date} onChange={setDate} /></div>
      </div>
      {result ? (
        <div className="mb-3 text-sm">
          {result.unmatched.length > 0 ? <p className="mb-2 text-[var(--color-negative)]">Not found, so left out: {result.unmatched.join(", ")}</p> : null}
          <table className="mb-3 w-full"><tbody>{result.postings.map((p, i) => <tr key={i} className="border-b border-[var(--color-divider-tertiary)]"><td className="py-1">{name(p.accountId)}</td><td className="text-right">{p.type === "DEBIT" ? money(p.amount) : ""}</td><td className="text-right">{p.type === "CREDIT" ? money(p.amount) : ""}</td></tr>)}</tbody></table>
          <Button variant="primary" disabled={busy || result.postings.length < 2} onClick={() => void post()}>{busy ? "Posting..." : "Post journal entry"}</Button>
        </div>
      ) : null}
    </div>
  );
}

// RIGHTTOOL #137 Audit Log Transaction Date Filter
/** RightTool's Audit Log with the transaction date filter: who touched which entries and when, filtered by the entry's own date as well. */
function AuditLog() {
  const [txns, setTxns] = useState<Transaction[] | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => { getServiceContainer().transactionService.listTransactions().then(setTxns).catch(() => setTxns([])); }, []);
  const rows = useMemo(() => (txns ?? []).filter((t) => (!from || t.transactionDate >= from) && (!to || t.transactionDate <= to)).flatMap((t) => (t.auditLog ?? []).map((e) => ({ t, e }))).sort((a, b) => b.e.timestamp.localeCompare(a.e.timestamp)).slice(0, 500), [txns, from, to]);
  return (
    <div className="max-w-4xl">
      <div className="mb-3 flex items-end gap-4"><div className="w-44"><label className="mb-1 block text-sm">Transaction date from</label><DateField value={from} onChange={setFrom} /></div><div className="w-44"><label className="mb-1 block text-sm">to</label><DateField value={to} onChange={setTo} /></div></div>
      <table className="w-full text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-2">When</th><th>Event</th><th>Type</th><th>Transaction date</th><th>Payee</th></tr></thead>
        <tbody>{txns === null ? <tr><td colSpan={5} className="py-8 text-center">Loading…</td></tr> : rows.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-[var(--color-text-primary)]">Nothing in this range.</td></tr> : rows.map(({ t, e }, i) => <tr key={`${t.id}-${i}`} className="border-b border-[var(--color-divider-tertiary)]"><td className="py-1.5">{new Date(e.timestamp).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</td><td className="capitalize">{e.action}</td><td>{t.type.toLowerCase().replaceAll("_", " ")}</td><td>{show(t.transactionDate)}</td><td>{t.payee ?? ""}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
