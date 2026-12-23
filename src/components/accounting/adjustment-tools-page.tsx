"use client";

import { useEffect, useMemo, useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DateField } from "@/components/ui/date-field";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { balanceAsOf, netDebitInRange, planBalanceAdjustment, planReallocation, postingsCsv, type PlannedPosting, type ReallocateTarget, type Side } from "@/lib/accounting/adjustments";
import { localTodayIso } from "@/shared/utils/date";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { isCreditNormalCategory } from "@/modules/accounting/presentation/transaction-type-policy";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const show = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

function download(csv: string, name: string) {
  const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${name}.csv`;
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

// RIGHTTOOL #168 Balance Sheet Adjustment Tool
// RIGHTTOOL #169 Reallocate from Reports via Journal Entry
/** Journal-entry tools from RightTool: Reallocate and the Balance Sheet adjustment. Both preview a NEW journal entry; nothing already posted is rewritten. */
export function AdjustmentToolsPage() {
  const [tab, setTab] = useState<"reallocate" | "balance" | "account">("reallocate");
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => { getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([])); }, []);
  const tabButton = (value: typeof tab, label: string) => (
    <button type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={`rounded-full border px-4 py-1.5 text-sm ${tab === value ? "border-[var(--color-qbo-green)] bg-[var(--color-container-background-secondary)] font-medium text-[var(--color-text-global)]" : "border-[var(--color-divider-tertiary)] text-[var(--color-text-primary)]"}`}>{label}</button>
  );
  return (
    <div className="px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-4`}>Adjustment tools</h1>
      {/* RIGHTTOOL #176 Reallocate in Expense Pages */}
      {/* RIGHTTOOL #215 Move To/From Categories and Items (moving amounts between categories is done through Reallocate) */}
      {/* RIGHTTOOL #223 Reallocate Location in Expense Pages */}
      <div className="mb-5 flex gap-2">{tabButton("reallocate", "Reallocate")}{tabButton("balance", "Balance Sheet adjustment")}{tabButton("account", "Allocate an account")}</div>
      {tab === "reallocate" ? <Reallocate accounts={accounts} /> : tab === "balance" ? <BalanceAdjust accounts={accounts} /> : <AllocateAccount accounts={accounts} />}
    </div>
  );
}

function PostingsPreview({ postings, accounts, onPost, busy, csvName }: { postings: PlannedPosting[]; accounts: Account[]; onPost: () => void; busy: boolean; csvName: string }) {
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  return (
    <div className="mt-5 rounded-lg border border-[var(--color-divider-tertiary)] p-4">
      <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">The journal entry this makes</p>
      <table className="mb-4 w-full text-sm">
        <thead><tr className="border-b border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-1">Account</th><th className="py-1 text-right">Debit</th><th className="py-1 text-right">Credit</th><th className="py-1 pl-4">Class / location</th></tr></thead>
        <tbody>
          {postings.map((p, i) => (
            <tr key={i} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="py-1">{name(p.accountId)}</td>
              <td className="py-1 text-right">{p.type === "DEBIT" ? money(p.amount) : ""}</td>
              <td className="py-1 text-right">{p.type === "CREDIT" ? money(p.amount) : ""}</td>
              <td className="py-1 pl-4 text-[var(--color-text-primary)]">{[p.details?.class, p.details?.location].filter(Boolean).join(" / ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-3">
        <Button variant="primary" disabled={busy} onClick={onPost}>{busy ? "Posting..." : "Post this journal entry"}</Button>
        <Button variant="secondary" onClick={() => download(postingsCsv(postings, name), csvName)}>Export as CSV</Button>
      </div>
    </div>
  );
}

async function postJournal(date: string, memo: string, postings: PlannedPosting[]) {
  const services = getServiceContainer();
  const created = await services.transactionService.createTransaction({ type: "JOURNAL_ENTRY", transactionDate: date, memo, accountLabel: "Split", postings } as never);
  await services.transactionService.postTransaction(created.id);
}

function Reallocate({ accounts }: { accounts: Account[] }) {
  const { toast } = useToast();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<{ txn: Transaction; index: number } | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => localTodayIso());
  const [targets, setTargets] = useState<(ReallocateTarget & { id: number })[]>([{ id: 1, accountId: "", percent: 100 }]);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<PlannedPosting[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getServiceContainer().transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([])); }, []);
  const accountOptions = useMemo(() => accounts.filter((a) => a.status === "ACTIVE").sort((a, b) => a.name.localeCompare(b.name)).map((a) => ({ value: a.id, label: a.name })), [accounts]);
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: { txn: Transaction; index: number }[] = [];
    for (const t of [...txns].sort((a, b) => b.transactionDate.localeCompare(a.transactionDate))) {
      if (t.reversedAt) continue;
      t.postings.forEach((p, index) => {
        const acct = accounts.find((a) => a.id === p.accountId);
        if (!acct || ["BANK", "CREDIT_CARD", "ACCOUNTS_PAYABLE", "ACCOUNTS_RECEIVABLE"].includes(acct.category)) return;
        const hay = `${t.payee ?? ""} ${t.memo ?? ""} ${p.description ?? ""} ${acct.name} ${p.amount}`.toLowerCase();
        if (!q || hay.includes(q)) out.push({ txn: t, index });
      });
      if (out.length >= 60) break;
    }
    return out.slice(0, 60);
  }, [txns, accounts, search]);

  function choose(r: { txn: Transaction; index: number }) {
    setPicked(r);
    setAmount(r.txn.postings[r.index].amount.toFixed(2));
    setPlan(null);
    setError("");
  }
  function preview() {
    if (!picked) return;
    const line = picked.txn.postings[picked.index];
    const result = planReallocation({ sourceAccountId: line.accountId, sourceSide: line.type as Side, amount: Number(amount), sourceDetails: line.details, targets, memo: `Reallocated from ${name(line.accountId)}${picked.txn.payee ? ` (${picked.txn.payee})` : ""}` });
    if ("error" in result) { setError(result.error); setPlan(null); } else { setError(""); setPlan(result.postings); }
  }
  async function post() {
    if (!plan || !picked) return;
    const ok = await requestConfirmation({ title: "Post this reallocation?", message: "A new journal entry is posted. The original transaction is not changed; void the journal entry to undo it.", confirmLabel: "Post", cancelLabel: "Cancel" });
    if (!ok) return;
    setBusy(true);
    try { await postJournal(date, `Reallocation of ${picked.txn.payee ?? "transaction"} ${show(picked.txn.transactionDate)}`, plan); toast({ variant: "success", title: "Journal entry posted" }); setPlan(null); setPicked(null); }
    catch (err) { toast({ variant: "error", title: "Could not post", description: err instanceof Error ? err.message : undefined }); }
    finally { setBusy(false); }
  }
  const total = Math.round(targets.reduce((s, t) => s + (Number(t.percent) || 0), 0) * 100) / 100;

  return (
    <div>
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Pick the expense (or income) line to move, say where it should go, and post a journal entry that moves it. The original stays as it is.</p>
      <div className="mb-3 w-72"><InputField label="Find a transaction line" placeholder="Payee, memo, account or amount" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="mb-5 max-h-64 overflow-auto rounded border border-[var(--color-divider-tertiary)]">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((r) => {
              const p = r.txn.postings[r.index];
              const on = picked?.txn.id === r.txn.id && picked.index === r.index;
              return (
                <tr key={`${r.txn.id}:${r.index}`} onClick={() => choose(r)} className={`cursor-pointer border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)] ${on ? "bg-[var(--color-container-background-secondary)] font-medium" : ""}`}>
                  <td className="px-3 py-2">{show(r.txn.transactionDate)}</td><td className="px-3 py-2">{r.txn.payee ?? ""}</td><td className="px-3 py-2">{name(p.accountId)}</td>
                  <td className="px-3 py-2 text-[var(--color-text-primary)]">{[p.details?.class, p.details?.location].filter(Boolean).join(" / ")}</td><td className="px-3 py-2 text-right">{money(p.amount)} {p.type === "DEBIT" ? "Dr" : "Cr"}</td>
                </tr>
              );
            })}
            {rows.length === 0 ? <tr><td className="px-3 py-6 text-center text-[var(--color-text-primary)]">No matching lines.</td></tr> : null}
          </tbody>
        </table>
      </div>

      {picked ? (
        <div>
          <div className="mb-4 flex flex-wrap items-end gap-4">
            <div className="w-44"><InputField label="Amount to move" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setPlan(null); }} /></div>
            <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">Journal date</label><DateField value={date} onChange={setDate} /></div>
          </div>
          <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Move it to (percentages add up to 100, now {total})</p>
          {targets.map((t) => (
            <div key={t.id} className="mb-2 flex flex-wrap items-end gap-3">
              <div className="w-64"><Select label="" value={t.accountId} onChange={(v) => { setTargets(targets.map((x) => (x.id === t.id ? { ...x, accountId: v } : x))); setPlan(null); }} options={accountOptions} placeholder="Account" allowCustomValue={false} menuInPortal /></div>
              <div className="w-24"><InputField label="" aria-label="Percent" inputMode="decimal" value={String(t.percent)} onChange={(e) => { setTargets(targets.map((x) => (x.id === t.id ? { ...x, percent: Number(e.target.value) || 0 } : x))); setPlan(null); }} /></div>
              <div className="w-36"><InputField label="" aria-label="Class" placeholder="Class" value={t.className ?? ""} onChange={(e) => setTargets(targets.map((x) => (x.id === t.id ? { ...x, className: e.target.value } : x)))} /></div>
              <div className="w-36"><InputField label="" aria-label="Location" placeholder="Location" value={t.location ?? ""} onChange={(e) => setTargets(targets.map((x) => (x.id === t.id ? { ...x, location: e.target.value } : x)))} /></div>
              {targets.length > 1 ? <button type="button" onClick={() => setTargets(targets.filter((x) => x.id !== t.id))} className="pb-2 text-sm text-[var(--color-negative)] hover:underline">Remove</button> : null}
            </div>
          ))}
          <button type="button" onClick={() => setTargets([...targets, { id: Math.max(...targets.map((t) => t.id)) + 1, accountId: "", percent: 0 }])} className="mb-4 text-sm text-[var(--color-link-action)] hover:underline">+ Add destination</button>
          <div><Button variant="primary" onClick={preview}>Preview journal entry</Button></div>
          {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
          {plan ? <PostingsPreview postings={plan} accounts={accounts} onPost={() => void post()} busy={busy} csvName="reallocation" /> : null}
        </div>
      ) : null}
    </div>
  );
}

function BalanceAdjust({ accounts }: { accounts: Account[] }) {
  const { toast } = useToast();
  const sheet = useMemo(() => accounts.filter((a) => a.status === "ACTIVE" && !["INCOME", "OTHER_INCOME", "EXPENSE", "OTHER_EXPENSE"].includes(a.category)).sort((a, b) => a.name.localeCompare(b.name)), [accounts]);
  const [desired, setDesired] = useState<Record<string, string>>({});
  const [offsetId, setOffsetId] = useState("");
  const [txns, setTxns] = useState<Transaction[]>([]);
  useEffect(() => { getServiceContainer().transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([])); }, []);
  const [date, setDate] = useState(() => localTodayIso());
  const [plan, setPlan] = useState<PlannedPosting[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const equity = sheet.filter((a) => a.category === "EQUITY").map((a) => ({ value: a.id, label: a.name }));
  useEffect(() => { if (!offsetId) { const re = sheet.find((a) => a.category === "EQUITY" && /retained/i.test(a.name)); if (re) setOffsetId(re.id); } }, [sheet, offsetId]);

  function preview() {
    if (!offsetId) return setError("Choose the equity account that takes the difference (usually Retained Earnings).");
    const rows = sheet.flatMap((a) => (desired[a.id]?.trim() ? [{ accountId: a.id, creditNormal: isCreditNormalCategory(a.category), current: date < localTodayIso() ? balanceAsOf(a.id, isCreditNormalCategory(a.category), date, txns) : a.currentBalance, desired: Number(desired[a.id]) }] : []));
    if (rows.some((r) => !Number.isFinite(r.desired))) return setError("A balance isn't a number.");
    const result = planBalanceAdjustment(rows, offsetId);
    if ("error" in result) { setPlan(null); setError(result.error); } else { setError(""); setPlan(result.postings); }
  }
  async function post() {
    if (!plan) return;
    const ok = await requestConfirmation({ title: "Post this adjustment?", message: "A new journal entry is posted to bring these balances to the numbers you typed. Void it to undo.", confirmLabel: "Post", cancelLabel: "Cancel" });
    if (!ok) return;
    setBusy(true);
    try { await postJournal(date, "Balance sheet adjustment", plan); toast({ variant: "success", title: "Journal entry posted" }); setPlan(null); setDesired({}); getServiceContainer().accountService.listAccounts(); }
    catch (err) { toast({ variant: "error", title: "Could not post", description: err instanceof Error ? err.message : undefined }); }
    finally { setBusy(false); }
  }
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Type the balance you want next to any account. The journal entry that gets there is previewed first; the difference goes to the equity account you choose. Balances shown are as of the journal date below, so pick a past date to adjust the books as they stood then.</p>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="w-72"><Select label="Difference goes to" value={offsetId} onChange={(v) => { setOffsetId(v); setPlan(null); }} options={equity} placeholder="Equity account" allowCustomValue={false} menuInPortal /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">Journal date</label><DateField value={date} onChange={setDate} /></div>
      </div>
      <table className="mb-4 w-full max-w-3xl text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-2">Account</th><th className="py-2 text-right">Balance now</th><th className="w-44 py-2 pl-4">Balance you want</th></tr></thead>
        <tbody>
          {sheet.map((a) => (
            <tr key={a.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="py-2">{a.name}</td><td className="py-2 text-right">{money(date < localTodayIso() ? balanceAsOf(a.id, isCreditNormalCategory(a.category), date, txns) : a.currentBalance)}</td>
              <td className="py-1 pl-4"><input aria-label={`Balance you want for ${a.name}`} inputMode="decimal" placeholder="no change" value={desired[a.id] ?? ""} onChange={(e) => { setDesired({ ...desired, [a.id]: e.target.value }); setPlan(null); }} className="h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-right" /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button variant="primary" onClick={preview}>Preview journal entry</Button>
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      {plan ? <PostingsPreview postings={plan} accounts={accounts} onPost={() => void post()} busy={busy} csvName="balance-adjustment" /> : null}
    </div>
  );
}

// RIGHTTOOL #242 Report Allocation Journal
/** RightTool's Report Allocation Journal: take what an account came to over a period and spread it by percent over other accounts, classes or locations. */
function AllocateAccount({ accounts }: { accounts: Account[] }) {
  const { toast } = useToast();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [source, setSource] = useState("");
  const [from, setFrom] = useState(() => `${localTodayIso().slice(0, 4)}-01-01`);
  const [to, setTo] = useState(() => localTodayIso());
  const [date, setDate] = useState(() => localTodayIso());
  const [targets, setTargets] = useState<(ReallocateTarget & { id: number })[]>([{ id: 1, accountId: "", percent: 100 }]);
  const [plan, setPlan] = useState<PlannedPosting[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { getServiceContainer().transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([])); }, []);
  const options = useMemo(() => accounts.filter((a) => a.status === "ACTIVE").sort((a, b) => a.name.localeCompare(b.name)).map((a) => ({ value: a.id, label: a.name })), [accounts]);
  const net = source ? netDebitInRange(source, from, to, txns) : 0;
  function preview() {
    if (!source) return setError("Choose the account to spread.");
    if (net === 0) return setError("That account has nothing in this period.");
    const result = planReallocation({ sourceAccountId: source, sourceSide: net > 0 ? "DEBIT" : "CREDIT", amount: Math.abs(net), targets, memo: `Allocation of ${accounts.find((a) => a.id === source)?.name ?? "account"} ${show(from)} to ${show(to)}` });
    if ("error" in result) { setPlan(null); setError(result.error); } else { setError(""); setPlan(result.postings); }
  }
  async function post() {
    if (!plan) return;
    setBusy(true);
    try { await postJournal(date, "Allocation journal", plan); toast({ variant: "success", title: "Journal entry posted" }); setPlan(null); }
    catch (err) { toast({ variant: "error", title: "Could not post", description: err instanceof Error ? err.message : undefined }); }
    finally { setBusy(false); }
  }
  const total = Math.round(targets.reduce((s, t) => s + (Number(t.percent) || 0), 0) * 100) / 100;
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Pick an account and a period. Whatever it came to is spread by percentage as a new journal entry, so you can see and post it. Nothing posted is changed.</p>
      <div className="mb-3 flex flex-wrap items-end gap-4">
        <div className="w-72"><Select label="Account" value={source} onChange={(v) => { setSource(v); setPlan(null); }} options={options} placeholder="Choose an account" allowCustomValue={false} menuInPortal /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">From</label><DateField value={from} onChange={(v) => { setFrom(v); setPlan(null); }} /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">To</label><DateField value={to} onChange={(v) => { setTo(v); setPlan(null); }} /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">Journal date</label><DateField value={date} onChange={setDate} /></div>
      </div>
      {source ? <p className="mb-3 text-sm">In this period the account came to <strong>{money(Math.abs(net))}</strong> {net >= 0 ? "(debit)" : "(credit)"}.</p> : null}
      <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Spread it over (percentages add up to 100, now {total})</p>
      {targets.map((t) => (
        <div key={t.id} className="mb-2 flex flex-wrap items-end gap-3">
          <div className="w-64"><Select label="" value={t.accountId} onChange={(v) => { setTargets(targets.map((x) => (x.id === t.id ? { ...x, accountId: v } : x))); setPlan(null); }} options={options} placeholder="Account" allowCustomValue={false} menuInPortal /></div>
          <div className="w-24"><InputField label="" aria-label="Percent" inputMode="decimal" value={String(t.percent)} onChange={(e) => { setTargets(targets.map((x) => (x.id === t.id ? { ...x, percent: Number(e.target.value) || 0 } : x))); setPlan(null); }} /></div>
          <div className="w-36"><InputField label="" aria-label="Class" placeholder="Class" value={t.className ?? ""} onChange={(e) => setTargets(targets.map((x) => (x.id === t.id ? { ...x, className: e.target.value } : x)))} /></div>
          <div className="w-36"><InputField label="" aria-label="Location" placeholder="Location" value={t.location ?? ""} onChange={(e) => setTargets(targets.map((x) => (x.id === t.id ? { ...x, location: e.target.value } : x)))} /></div>
          {targets.length > 1 ? <button type="button" onClick={() => setTargets(targets.filter((x) => x.id !== t.id))} className="pb-2 text-sm text-[var(--color-negative)] hover:underline">Remove</button> : null}
        </div>
      ))}
      <button type="button" onClick={() => setTargets([...targets, { id: Math.max(...targets.map((t) => t.id)) + 1, accountId: "", percent: 0 }])} className="mb-4 text-sm text-[var(--color-link-action)] hover:underline">+ Add destination</button>
      <div><Button variant="primary" onClick={preview}>Preview journal entry</Button></div>
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      {plan ? <PostingsPreview postings={plan} accounts={accounts} onPost={() => void post()} busy={busy} csvName="allocation" /> : null}
    </div>
  );
}
