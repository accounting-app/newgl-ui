"use client";

import { checkNumbers } from "@/lib/print/print-queue";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { useBillApprovals } from "@/lib/hooks/use-bill-approvals";
import { approvalLabel, waitingFor } from "@/lib/bills/approvals";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ListFilter, MessageSquareText, SlidersHorizontal, X } from "lucide-react";
import { FullScreenFormShell, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useToast } from "@/components/ui/toast/toast-context";
import { useVendors } from "@/lib/hooks/use-vendors";
import { listBills, payBill } from "@/lib/services/bills-service";
import type { Bill } from "@/lib/services/bills-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";

const PAYMENT_CATEGORIES = new Set<Account["category"]>(["BANK", "CREDIT_CARD"]);
const CHECK_NEXT_KEY = "newgl:check-next:v1";
const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";
const TH = "px-3 py-4 text-xs font-semibold uppercase text-[var(--color-text-global)]";

const cents = (value: number) => Math.round(value * 100);
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const iso = (d: Date) => d.toLocaleDateString("en-CA");
const display = (isoDate: string) => new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-US");

// Columns the Customize list can hide (Payee, Due date, Open balance, Payment and Action always show).
type OptionalColumn = "ref" | "billDate" | "status" | "approval" | "credit" | "total";
const OPTIONAL_COLUMN_LABELS: Record<OptionalColumn, string> = {
  ref: "Ref no.",
  billDate: "Bill date",
  status: "Status",
  approval: "Bill approval",
  credit: "Credit applied",
  total: "Total amount"
};

const DUE_RANGES = [
  { value: "12m", label: "Last 12 months" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All dates" }
];
function dueRange(value: string): { from: string; to: string } {
  const now = new Date();
  if (value === "month") return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  if (value === "year") return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` };
  if (value === "all") return { from: "", to: "" };
  return { from: iso(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())), to: iso(now) };
}

// QBO's full-screen Pay Bills (/paybills?rtAccountId=...&rt=close). rtAccountId
// is the account the bills are paid from. Each ticked bill is paid in full (the
// ledger has no partial payments): its AP is cleared against the account.
export function PayBillsFormPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const approvals = useBillApprovals();
  const { items: vendors } = useVendors();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [accountId, setAccountId] = useState(params.get("rtAccountId") ?? "");
  const [date, setDate] = useState(() => iso(new Date()));
  const [startNo, setStartNo] = useState("1");
  const [printLater, setPrintLater] = useState(false);
  const [range, setRange] = useState("12m");
  const [payeeFilter, setPayeeFilter] = useState("");
  // RIGHTTOOL #219 Pay Bills Screen Enhancements
  // RightTool Pay Bills enhancements: filter by open balance.
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { activeCompany } = useCompany();
  const [hiddenColumns, setHiddenColumns] = usePersistedJSON<OptionalColumn[]>(
    activeCompany ? companyScopedKey(activeCompany.name, "pay-bills-hidden-columns") : "newgl:phase1:pending:pay-bills-hidden-columns",
    []
  );
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const customizeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!customizeOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (customizeRef.current && !customizeRef.current.contains(event.target as Node)) setCustomizeOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [customizeOpen]);
  const show = (id: OptionalColumn) => !hiddenColumns.includes(id);
  const menuRef = useRef<HTMLDivElement>(null);

  const reload = () => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
    listBills().then(setBills).catch(() => setBills([]));
  };
  useEffect(reload, [services]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try {
      const stored = Number(window.localStorage.getItem(CHECK_NEXT_KEY));
      if (Number.isInteger(stored) && stored > 0) setStartNo(String(stored));
    } catch {
      // storage unavailable: start at 1
    }
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  const payAccounts = useMemo(() => accounts.filter((a) => a.status === "ACTIVE" && PAYMENT_CATEGORIES.has(a.category)).sort((a, b) => a.name.localeCompare(b.name)), [accounts]);
  const account = accounts.find((a) => a.id === accountId);
  useEffect(() => {
    if (accounts.length === 0 || account) return;
    if (payAccounts[0]) setAccountId(payAccounts[0].id);
  }, [accounts, account, payAccounts]);
  const accountOptions = useMemo(() => payAccounts.map((a) => ({ value: a.id, label: a.name })), [payAccounts]);
  const vendorName = (id: string) => vendors.find((v) => v.id === id)?.name ?? "";
  const payeeOptions = useMemo(() => [{ value: "", label: "All payees" }, ...vendors.map((v) => ({ value: v.id, label: v.name }))], [vendors]);

  const today = iso(new Date());
  const { from, to } = dueRange(range);
  const rows = useMemo(
    () => bills.filter((b) => b.status === "OPEN" && (!from || b.dueDate >= from) && (!to || b.dueDate <= to) && (!payeeFilter || b.vendorId === payeeFilter) && (!minAmount || b.openBalance >= Number(minAmount)) && (!maxAmount || b.openBalance <= Number(maxAmount))).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [bills, from, to, payeeFilter, minAmount, maxAmount]
  );
  const chosen = rows.filter((b) => picked.has(b.id));
  const totalCents = chosen.reduce((sum, b) => sum + cents(b.openBalance), 0);
  const openTotal = rows.reduce((sum, b) => sum + b.openBalance, 0);
  const ready = (id: string) => waitingFor(approvals.settings, approvals.state, id) === null;
  const allPicked = rows.length > 0 && rows.filter((b) => ready(b.id)).every((b) => picked.has(b.id)) && rows.some((b) => ready(b.id));

  const closePage = () => leaveFormPage(router);
  const lastBillRef = useRef<string | null>(null);
  const toggle = (id: string) => setPicked((current) => {
    if (!current.has(id) && !ready(id)) { toast({ variant: "error", title: "This bill needs approval before it can be paid" }); return current; }
    const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const status = (b: Bill) => (b.dueDate < today ? `Overdue ${Math.round((Date.parse(today) - Date.parse(b.dueDate)) / 86400000)} days` : b.dueDate === today ? "Due today" : `Due in ${Math.round((Date.parse(b.dueDate) - Date.parse(today)) / 86400000)} days`);

  async function save(after: "stay" | "close") {
    setMenuOpen(false);
    if (!account) return setError("Choose the payment account.");
    if (chosen.length === 0) return setError("Tick at least one bill to pay.");
    if (chosen.some((b) => !ready(b.id))) return setError("Some of these bills still need approval.");
    setSaving(true);
    setError(null);
    try {
      const numbers = !printLater && /^\d+$/.test(startNo.trim()) ? checkNumbers(startNo, chosen.length) : [];
      for (const [i, bill] of chosen.entries()) await payBill(bill.id, { paymentAccountId: account.id, paymentDate: date, referenceNumber: numbers[i], printLater });
      if (!printLater) {
        const following = String((Number(startNo) || 0) + chosen.length);
        setStartNo(following);
        try {
          window.localStorage.setItem(CHECK_NEXT_KEY, following);
        } catch {
          // not persisted
        }
      }
      toast({ variant: "success", title: chosen.length === 1 ? "Bill paid" : `${chosen.length} bills paid` });
      setPicked(new Set());
      if (after === "close") closePage();
      else reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not pay these bills.");
      reload();
    } finally {
      setSaving(false);
    }
  }

  const footer = (
    <>
      <button type="button" onClick={closePage} className="text-base font-medium text-[var(--color-text-global)] hover:underline">Cancel</button>
      <button type="button" onClick={() => window.print()} className="text-base font-medium text-[var(--color-text-global)] hover:underline">Print</button>
      <div className="flex items-center gap-3">
        <Button variant="secondary" className="!rounded-md" disabled={saving} onClick={() => void save("stay")}>Save</Button>
        <div ref={menuRef} className="relative inline-flex">
          <Button className="!rounded-l-md !rounded-r-none" disabled={saving} onClick={() => void save("close")}>{saving ? "Saving..." : "Save and close"}</Button>
          <Button className="!rounded-l-none !rounded-r-md border-l border-l-white/30 !min-w-0 px-2" aria-label="More save options" disabled={saving} onClick={() => setMenuOpen((v) => !v)}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
          {menuOpen ? (
            <div className="absolute bottom-full right-0 mb-1 w-40 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
              <button type="button" onClick={() => void save("stay")} className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">Save and new</button>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );

  return (
    <FullScreenFormShell title="Pay Bills" onClose={closePage} footer={footer}>
      <div className="px-6 pb-8 pt-5">
        <section className="rounded-lg bg-[var(--color-container-background-secondary)] px-6 py-5">
          <div className="flex justify-end">
            <FeedbackButton className="flex items-center gap-2 font-medium text-[var(--color-link-action)] hover:underline"><MessageSquareText className="h-5 w-5" aria-hidden="true" />Give feedback</FeedbackButton>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-wrap items-start gap-4">
              <div className="w-[270px]">
                <span className={LABEL}>Payment account</span>
                <Select value={accountId} onChange={setAccountId} options={accountOptions} placeholder="Select account" allowCustomValue={false} />
                {account ? <p className="mt-3 text-sm"><strong className="text-[var(--color-text-global)]">Balance:</strong> {money(account.currentBalance)}</p> : null}
              </div>
              <div>
                <label className={LABEL} htmlFor="pb-date">Payment date</label>
                <InputField id="pb-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="w-[240px]" />
              </div>
              <div>
                <label className={LABEL} htmlFor="pb-no">Starting check no.</label>
                <InputField id="pb-no" value={startNo} disabled={printLater} onChange={(event) => setStartNo(event.target.value)} className="w-[240px]" />
              </div>
              <label className="mt-8 flex cursor-pointer items-center gap-3"><input type="checkbox" checked={printLater} onChange={(event) => setPrintLater(event.target.checked)} className="h-5 w-5 cursor-pointer rounded accent-[var(--color-ui-primary)]" />Print later</label>
            </div>
            <div className="text-right">
              <p className="text-sm uppercase text-[var(--color-text-global)]">Total payment amount</p>
              <p className="text-5xl text-[var(--color-text-global)]">{money(totalCents / 100)}</p>
            </div>
          </div>
        </section>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-6">
            <div className="w-[280px]">
              <span className={LABEL}>Due Date</span>
              <Select value={range} onChange={setRange} options={DUE_RANGES} placeholder="" allowCustomValue={false} />
            </div>
            <div className="relative">
              <button type="button" onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen} className="flex h-10 items-center gap-2 text-lg text-[var(--color-text-global)] hover:underline"><ListFilter className="h-5 w-5" aria-hidden="true" />Filters</button>
              {filtersOpen ? (
                <div className="absolute left-0 top-full z-20 mt-2 w-[280px] rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                  <span className={LABEL}>Payee</span>
                  <Select value={payeeFilter} onChange={setPayeeFilter} options={payeeOptions} placeholder="All payees" allowCustomValue={false} />
                  <span className={`${LABEL} mt-3`}>Open balance between</span>
                  <div className="flex items-center gap-2">
                    <input aria-label="Smallest open balance" inputMode="decimal" placeholder="min" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} className="h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" />
                    <input aria-label="Largest open balance" inputMode="decimal" placeholder="max" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} className="h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          <div className="relative" ref={customizeRef}>
            <button type="button" onClick={() => setCustomizeOpen((v) => !v)} aria-expanded={customizeOpen} className="flex items-center gap-2 text-lg text-[var(--color-text-global)] hover:underline"><SlidersHorizontal className="h-5 w-5" aria-hidden="true" />Customize</button>
            {customizeOpen ? (
              <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 text-left shadow-lg">
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Columns</p>
                <div className="flex flex-col gap-2">
                  {(Object.keys(OPTIONAL_COLUMN_LABELS) as OptionalColumn[]).map((id) => (
                    <Checkbox
                      key={id}
                      label={OPTIONAL_COLUMN_LABELS[id]}
                      checked={show(id)}
                      onChange={(e) => setHiddenColumns((current) => (e.target.checked ? current.filter((c) => c !== id) : [...current, id]))}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
        {range !== "all" ? (
          <p className="mt-4 inline-flex items-center gap-3 rounded-full bg-[var(--color-container-background-secondary)] px-4 py-2 text-sm text-[var(--color-text-global)]">
            Due Date: {display(from)}-{display(to)}
            <button type="button" aria-label="Clear the due date filter" onClick={() => setRange("all")}><X className="h-4 w-4" aria-hidden="true" /></button>
          </p>
        ) : null}

        <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[1150px] table-fixed border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left">
              <th className="w-12 px-3 py-4"><input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(rows.filter((b) => ready(b.id)).map((b) => b.id)))} aria-label="Select all bills" className="h-5 w-5 cursor-pointer accent-[var(--color-ui-primary)]" /></th>
              <th className={`${TH} w-[16%]`}>Payee</th>
              {show("ref") ? <th className={`${TH} w-[8%]`}>Ref no.</th> : null}
              {show("billDate") ? <th className={`${TH} w-[9%]`}>Bill date</th> : null}
              <th className={`${TH} w-[9%]`}>Due date ↑</th>
              {show("status") ? <th className={`${TH} w-[12%]`}>Status</th> : null}
              {show("approval") ? <th className={`${TH} w-[9%] text-right`}>Bill approval</th> : null}
              <th className={`${TH} w-[9%] text-right`}>Open balance</th>
              {show("credit") ? <th className={`${TH} w-[9%] text-right`}>Credit applied</th> : null}
              <th className={`${TH} w-[8%] text-right`}>Payment</th>
              {show("total") ? <th className={`${TH} w-[9%] text-right`}>Total amount</th> : null}
              <th className={`${TH} w-[6%] text-right`}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={12 - hiddenColumns.length} className="py-14 text-center"><p className="text-2xl font-semibold text-[var(--color-text-global)]">No results found</p><p className="mt-1">Remove some filters or try a different search</p></td></tr>
            ) : rows.map((b) => (
              <tr key={b.id} className="border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                <td className="px-3 py-3"><input type="checkbox" onMouseDown={(e) => { if (e.shiftKey) e.preventDefault(); }} checked={picked.has(b.id)} onChange={(e) => { const shift = (e.nativeEvent as MouseEvent).shiftKey && lastBillRef.current; if (shift) { const ids = rows.map((r) => r.id); const x = ids.indexOf(lastBillRef.current!), y = ids.indexOf(b.id); const want = !picked.has(b.id); setPicked((cur) => { const next = new Set(cur); for (const k of ids.slice(Math.min(x, y), Math.max(x, y) + 1)) { if (!ready(k)) continue; if (want) next.add(k); else next.delete(k); } return next; }); } else toggle(b.id); lastBillRef.current = b.id; }} aria-label={`Pay ${vendorName(b.vendorId)} bill ${b.billNumber ?? ""}`} className="h-5 w-5 cursor-pointer accent-[var(--color-ui-primary)]" /></td>
                <td className="truncate px-3 py-3">{vendorName(b.vendorId)}</td>
                {show("ref") ? <td className="truncate px-3 py-3">{b.billNumber ?? ""}</td> : null}
                {show("billDate") ? <td className="px-3 py-3">{display(b.billDate)}</td> : null}
                <td className="px-3 py-3">{display(b.dueDate)}</td>
                {show("status") ? <td className={`px-3 py-3 ${b.dueDate < today ? "text-[var(--color-negative)]" : ""}`}>{status(b)}</td> : null}
                {show("approval") ? <td className="px-3 py-3 text-right">{approvalLabel(approvals.settings, approvals.state, b.id) || "—"}</td> : null}
                <td className="px-3 py-3 text-right">{money(b.openBalance)}</td>
                {show("credit") ? <td className="px-3 py-3 text-right">{money(0)}</td> : null}
                <td className="px-3 py-3 text-right">{picked.has(b.id) ? money(b.openBalance) : ""}</td>
                {show("total") ? <td className="px-3 py-3 text-right">{money(b.openBalance)}</td> : null}
                <td className="px-3 py-3 text-right">
                  {waitingFor(approvals.settings, approvals.state, b.id) ? (
                    <button type="button" onClick={() => approvals.approve(b.id, waitingFor(approvals.settings, approvals.state, b.id)!)} className="text-[var(--color-link-action)] hover:underline">{waitingFor(approvals.settings, approvals.state, b.id) === "bill" ? "Approve bill" : "Approve payment"}</button>
                  ) : (
                    <button type="button" onClick={() => toggle(b.id)} className="text-[var(--color-link-action)] hover:underline">{picked.has(b.id) ? "Unselect" : "Select"}</button>
                  )}
                  {" "}
                  {!waitingFor(approvals.settings, approvals.state, b.id) ? (
                    <button type="button" title="Opens a vendor credit for this vendor, ready to fill in" onClick={() => { try { window.localStorage.setItem("newgl:credit-copy:v1:vendorcredit", JSON.stringify({ payee: vendorName(b.vendorId), memo: `Credit for bill ${b.billNumber ?? ""}`.trim(), lines: [{ accountId: "", description: `Bill ${b.billNumber ?? ""}`.trim(), amount: b.openBalance.toFixed(2) }] })); } catch { /* opens empty */ } window.open("/vendorcredit?copy=1", "_blank"); }} className="ml-3 text-[var(--color-link-action)] hover:underline">Credit</button>
                  ) : null}
                </td>
              </tr>
            ))}
            <tr className="border-y-2 border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-secondary)] font-semibold text-[var(--color-text-global)]">
              <td />
              <td colSpan={2 + (show("ref") ? 1 : 0) + (show("billDate") ? 1 : 0) + (show("status") ? 1 : 0) + (show("approval") ? 1 : 0)} className="px-3 py-3">Total payment</td>
              <td className="px-3 py-3 text-right">{money(openTotal)}</td>
              {show("credit") ? <td className="px-3 py-3 text-right">{money(0)}</td> : null}
              <td className="px-3 py-3 text-right">{money(totalCents / 100)}</td>
              {show("total") ? <td className="px-3 py-3 text-right">{money(openTotal)}</td> : null}
              <td />
            </tr>
          </tbody>
        </table>
        </div>
        <p className="mt-4 text-right text-[var(--color-text-global)]">{rows.length === 0 ? "0 - 0" : `1 - ${rows.length}`} of {rows.length} items</p>
        {error ? <p className="mt-3 text-sm text-[var(--color-negative)]" role="alert">{error}</p> : null}
      </div>
    </FullScreenFormShell>
  );
}
