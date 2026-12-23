"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Printer, X } from "lucide-react";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { DateField } from "@/components/ui/date-field";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { useCompany } from "@/lib/company/company-provider";
import { SEARCH_TYPE_LABEL, filterSearchRows, isoFromQboDate, qboDateFromIso, searchRows, searchTypeFromParam, type AmountFilter } from "@/lib/accounting/transaction-search";
import { printHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Transaction } from "@/modules/accounting/domain/models";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";

/** The ledger stores a full timestamp; show it as a US date. */
// A full timestamp (UTC) is shown as the date in the user's own time zone, so an evening edit isn't dated tomorrow.
function modifiedLabel(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return value;
  const stamp = new Date(value);
  return formatUsDate(value.length > 10 && !Number.isNaN(stamp.getTime()) ? localTodayIso(stamp) : value.slice(0, 10));
}

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const PAGE_SIZE = 50;
const HEAD = "px-3 py-4 text-left text-sm font-semibold uppercase tracking-wide text-[var(--color-text-global)]";
const CELL = "px-3 py-5 text-base text-[var(--color-text-global)]";
const AMOUNT_OPS = [
  { value: "", label: "Any amount" },
  { value: "eq", label: "Equals" },
  { value: "gt", label: "Greater than" },
  { value: "lt", label: "Less than" }
];
const AMOUNT_TEXT = { eq: "equals", gt: "over", lt: "under" } as const;

/** QuickBooks' Advanced transactions search: every transaction, narrowed by date, type, reference, contact and amount. */
// RIGHTTOOL #238 Transaction Browser (covered by this page and Find and replace)
export function TransactionSearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { activeCompany } = useCompany();
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [from, setFrom] = useState(isoFromQboDate(params.get("START_DATE")));
  const [to, setTo] = useState(isoFromQboDate(params.get("END_DATE")));
  const [type, setType] = useState<Transaction["type"] | "">(searchTypeFromParam(params.get("TRANSACTION_TYPE")));
  const [ref, setRef] = useState("");
  const [contact, setContact] = useState("");
  const [amount, setAmount] = useState<AmountFilter>({ op: "", value: 0 });
  const [amountText, setAmountText] = useState("");
  const [showMemo, setShowMemo] = useState(true);
  const [page, setPage] = useState(1);
  // RightTool "Batch Delete In Search": tick the results and void them together (the books keep the voided entry, as with a single void).
  const { toast } = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const tickPicked = useRangeSelect(() => shown.filter((r) => !r.status).map((r) => r.id), setPicked);
  const [busy, setBusy] = useState(false);
  async function voidPicked() {
    const ids = [...picked];
    const ok = await requestConfirmation({ title: `Void ${ids.length} transaction${ids.length === 1 ? "" : "s"}?`, message: "Each one is voided: it stays in the books marked Voided, with its amount reversed. This can't be undone.", confirmLabel: "Void", cancelLabel: "Cancel", warning: true });
    if (!ok) return;
    setBusy(true);
    let done = 0;
    for (const id of ids) { try { await services.transactionService.voidTransaction(id); done += 1; } catch { /* counted below */ } }
    setBusy(false);
    setPicked(new Set());
    toast(done === ids.length ? { variant: "success", title: `${done} voided` } : { variant: "error", title: `Voided ${done} of ${ids.length}` });
    setTransactions(await services.transactionService.listTransactions());
  }

  // RIGHTTOOL #159 Batch Delete In Search
  // RightTool "Batch Delete In Search": delete every ticked transaction in one go (reconciled ones are refused by the service).
  async function deletePicked() {
    const ids = [...picked];
    const ok = await requestConfirmation({ title: `Delete ${ids.length} transaction${ids.length === 1 ? "" : "s"}?`, message: "They are removed from the books. Reconciled transactions are not deleted. You can undo this from Settings > Ledger > Version history.", confirmLabel: "Delete", warning: true });
    if (!ok) return;
    setBusy(true);
    // The search lists transactions; the register service deletes register entries, so find each one's entry first.
    try {
      const entryIds: string[] = [];
      for (const id of ids) {
        const { registerEntries } = await services.registerService.getTransactionDetail(id);
        if (registerEntries[0]) entryIds.push(registerEntries[0].id);
      }
      if (entryIds.length === 0) throw new Error("None of the ticked transactions has a register entry to delete.");
      await services.registerService.batchDeleteRegisterEntries(entryIds);
      toast({ variant: "success", title: `${entryIds.length} deleted` });
    } catch (err) {
      toast({ variant: "error", title: "Could not delete", description: err instanceof Error ? err.message : undefined });
    }
    setBusy(false);
    setPicked(new Set());
    setTransactions(await services.transactionService.listTransactions());
  }

  useEffect(() => {
    services.transactionService.listTransactions().then(setTransactions).catch(() => setTransactions([]));
  }, [services, activeCompany?.name]);
  // The filters stay in the address, in QuickBooks' own shape.
  useEffect(() => {
    const next = new URLSearchParams();
    if (type) next.set("TRANSACTION_TYPE", type === "DEPOSIT" ? "27" : type);
    if (from) next.set("START_DATE", qboDateFromIso(from));
    if (to) next.set("END_DATE", qboDateFromIso(to));
    window.history.replaceState(null, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
    setPage(1);
  }, [type, from, to]);

  const rows = useMemo(() => filterSearchRows(searchRows(transactions ?? []), { from, to, type, ref, contact, amount }), [transactions, from, to, type, ref, contact, amount]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const chips: { label: string; clear: () => void }[] = [
    ...(from || to ? [{ label: `Date range: ${from ? formatUsDate(from) : "…"}-${to ? formatUsDate(to) : "…"}`, clear: () => { setFrom(""); setTo(""); } }] : []),
    ...(type ? [{ label: `Transaction type: ${SEARCH_TYPE_LABEL[type]}`, clear: () => setType("") }] : []),
    ...(ref.trim() ? [{ label: `Reference number: ${ref.trim()}`, clear: () => setRef("") }] : []),
    ...(contact.trim() ? [{ label: `Contact: ${contact.trim()}`, clear: () => setContact("") }] : []),
    ...(amount.op ? [{ label: `Amount ${AMOUNT_TEXT[amount.op]} ${money(amount.value)}`, clear: () => { setAmount({ op: "", value: 0 }); setAmountText(""); } }] : [])
  ];

  function setAmountOp(op: string) {
    const value = Number(amountText) || 0;
    setAmount(op ? { op: op as AmountFilter["op"], value } : { op: "", value: 0 });
  }
  function exportCsv() {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const lines = [["Date", "Type", "Ref no.", "Contact", "Due date", "Balance", "Amount", "Memo", "Last modified", "Status"], ...rows.map((r) => [formatUsDate(r.date), SEARCH_TYPE_LABEL[r.type], r.ref, r.contact, r.dueDate ? formatUsDate(r.dueDate) : "", r.balance.toFixed(2), r.amount.toFixed(2), r.memo, modifiedLabel(r.modified), r.status])];
    const url = URL.createObjectURL(new Blob([lines.map((l) => l.map(escape).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function printList() {
    const esc = (v: string) => v.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
    printHtml(`<h2>Advanced transactions search</h2><table border="1" cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:13px"><tr><th>Date</th><th>Type</th><th>Ref no.</th><th>Contact</th><th>Amount</th><th>Memo</th></tr>${rows.map((r) => `<tr><td>${formatUsDate(r.date)}</td><td>${SEARCH_TYPE_LABEL[r.type]}</td><td>${esc(r.ref)}</td><td>${esc(r.contact)}</td><td align="right">${money(r.amount)}</td><td>${esc(r.memo)}</td></tr>`).join("")}</table>`);
  }

  return (
    <div className="px-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[32px] font-semibold text-[var(--color-text-global)]">Advanced transactions search</h1>
        <p className="text-base text-[var(--color-text-global)]">
          <button type="button" onClick={() => router.push("/all-apps/sales-get-paid/sales-transactions")} className="text-[var(--color-link-action)] hover:underline">Go to all transactions</button> or{" "}
          <button type="button" onClick={() => router.push("/find-replace")} className="mr-4 text-[var(--color-link-action)] hover:underline">Find and replace</button>
          <FeedbackButton className="text-[var(--color-link-action)] hover:underline">Send us feedback</FeedbackButton>
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-[560px]">
            <p className="mb-1 text-base text-[var(--color-text-global)]">Date range</p>
            <div className="flex items-center gap-2"><DateField value={from} onChange={setFrom} className="flex-1" /><span className="text-[var(--color-text-primary)]">to</span><DateField value={to} onChange={setTo} className="flex-1" /></div>
          </div>
          <div className="w-[290px]">
            <Select label="Transaction type" value={type} onChange={(v) => setType(v as Transaction["type"] | "")} options={[{ value: "", label: "All transaction types" }, ...(Object.keys(SEARCH_TYPE_LABEL) as Transaction["type"][]).map((id) => ({ value: id, label: SEARCH_TYPE_LABEL[id] }))]} placeholder="Select..." allowCustomValue={false} />
          </div>
          <div className="w-[290px]"><InputField label="Reference number" placeholder="Type..." value={ref} onChange={(e) => setRef(e.target.value)} /></div>
          <div className="w-[290px]"><InputField label="Contact" placeholder="Type a name..." value={contact} onChange={(e) => setContact(e.target.value)} /></div>
          <div className="flex w-[290px] items-end gap-2">
            <div className="flex-1"><Select label="Amount" value={amount.op} onChange={setAmountOp} options={AMOUNT_OPS} placeholder="Select..." allowCustomValue={false} /></div>
            {amount.op ? <div className="w-28"><NumberField aria-label="Amount to compare" currency value={amountText} onChange={(e) => { setAmountText(e.target.value); setAmount({ op: amount.op, value: Number(e.target.value) || 0 }); }} /></div> : null}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button type="button" aria-label="Print the list" onClick={printList} className="text-[var(--color-text-global)]"><Printer className="h-6 w-6" aria-hidden="true" /></button>
          <button type="button" aria-label="Export to CSV" onClick={exportCsv} className="text-[var(--color-text-global)]"><Download className="h-6 w-6" aria-hidden="true" /></button>
          <DropdownMenu items={[{ label: showMemo ? "Hide Memo/Description" : "Show Memo/Description", onSelect: () => setShowMemo((v) => !v) }]} trigger={(props) => <button type="button" {...props} className="text-lg text-[var(--color-text-global)]">Customize</button>} />
        </div>
      </div>

      {chips.length ? (
        <div className="mt-5 flex flex-wrap gap-3">
          {chips.map((chip) => (
            <span key={chip.label} className="inline-flex items-center gap-3 rounded-full bg-[var(--color-container-background-accent)] px-4 py-2 text-base text-[var(--color-text-global)]">
              {chip.label}
              <button type="button" aria-label={`Remove ${chip.label}`} onClick={chip.clear}><X className="h-4 w-4" aria-hidden="true" /></button>
            </span>
          ))}
        </div>
      ) : null}

      {picked.size > 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 text-sm">
          <span className="font-medium">{picked.size} selected</span>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void voidPicked()}>{busy ? "Working..." : "Void selected"}</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void deletePicked()}>Delete selected</Button>
          <button type="button" onClick={() => setPicked(new Set())} className="text-[var(--color-link-action)] hover:underline">Clear</button>
        </div>
      ) : null}
      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse">
          <thead>
            <tr className="border-b border-[var(--color-divider-tertiary)]">
              <th className="w-10 px-2"><input type="checkbox" aria-label="Select all on this page" checked={shown.some((r) => !r.status) && shown.filter((r) => !r.status).every((r) => picked.has(r.id))} onChange={(e) => setPicked(e.target.checked ? new Set([...picked, ...shown.filter((r) => !r.status).map((r) => r.id)]) : new Set([...picked].filter((id) => !shown.some((r) => r.id === id))))} /></th>
              <th className={HEAD}>Date ↓</th><th className={HEAD}>Type</th><th className={HEAD}>Ref no.</th><th className={HEAD}>Contact</th><th className={HEAD}>Due date</th>
              <th className={`${HEAD} text-right`}>Balance</th><th className={`${HEAD} text-right`}>Amount</th>
              {showMemo ? <th className={HEAD}>Memo/Description</th> : null}
              <th className={HEAD}>Last modified date</th><th className={HEAD}>Status</th>
            </tr>
          </thead>
          <tbody>
            {transactions === null ? <tr><td colSpan={11} className="py-12 text-center text-[var(--color-text-primary)]">Loading…</td></tr> : null}
            {transactions !== null && shown.length === 0 ? <tr><td colSpan={11} className="py-12 text-center text-lg text-[var(--color-text-global)]">No transactions match this search.</td></tr> : null}
            {shown.map((r) => (
              <tr key={r.id} className="border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                <td className="px-2">{r.status ? null : <input type="checkbox" aria-label="Select transaction" checked={picked.has(r.id)} onMouseDown={keepShiftClick} onChange={(e) => tickPicked(r.id, e.target.checked, e)} />}</td>
                <td className={CELL}>{formatUsDate(r.date)}</td>
                <td className={CELL}>{SEARCH_TYPE_LABEL[r.type]}</td>
                <td className={CELL}>{r.ref}</td>
                <td className={`${CELL} text-[var(--color-link-action)]`}>{r.contact}</td>
                <td className={CELL}>{r.dueDate ? formatUsDate(r.dueDate) : ""}</td>
                <td className={`${CELL} text-right`}>{money(r.balance)}</td>
                <td className={`${CELL} text-right`}>{money(r.amount)}</td>
                {showMemo ? <td className={`${CELL} max-w-[260px] truncate`}>{r.memo}</td> : null}
                <td className={CELL}>{modifiedLabel(r.modified)}</td>
                <td className={CELL}>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-end gap-6 text-base text-[var(--color-text-global)]">
        <span>{rows.length === 0 ? "0 Items" : `${(page - 1) * PAGE_SIZE + 1} - ${Math.min(rows.length, page * PAGE_SIZE)} of ${rows.length} Items`}</span>
        <span className="flex items-center gap-3">
          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="disabled:opacity-40"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
          Page <span className="rounded border border-[var(--color-input-border-primary)] px-4 py-2">{page}</span> of {pages}
          <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="disabled:opacity-40"><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
        </span>
      </div>
    </div>
  );
}
