"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, ChevronDown, ChevronUp, Settings } from "lucide-react";
import { externalServices } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { PageBreadcrumb, PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { PaymentLinkDialog } from "@/components/sales/payment-link-dialog";
import { useSalesData } from "@/components/sales/use-sales-data";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { QBO_SPLIT_MAIN_BUTTON, QBO_SPLIT_TOGGLE_BUTTON } from "@/components/ui/qbo-button-styles";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { COPY_TO_KEYS, paymentReferences } from "@/lib/accounting/document-lines";
import { dueStatus } from "@/lib/accounting/due-status";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { printHtml, transactionPrintHtml } from "@/lib/print/transaction-print";
import { presetRange } from "@/lib/reports/date-presets";
import type { Invoice } from "@/lib/services/invoices-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import { useUrlState } from "@/lib/url-state";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

const STATUS_OPTIONS = [["all", "All"], ["overdue", "Overdue"], ["open", "Not due yet"], ["paid", "Paid"], ["void", "Voided"]] as const;
const DATE_OPTIONS: [string, string][] = [["all_dates", "All dates"], ["today", "Today"], ["yesterday", "Yesterday"], ["this_week", "This week"], ["last_week", "Last week"], ["this_month", "This month"], ["last_month", "Last month"], ["this_quarter", "This quarter"], ["last_quarter", "Last quarter"], ["this_year", "This year"], ["last_year", "Last year"], ["last_7_days", "Last 7 days"], ["last_30_days", "Last 30 days"], ["last_90_days", "Last 90 days"], ["last_3_months", "Last 3 months"], ["last_12_months", "Last 12 months"]];
const ROW_OPTIONS = [50, 100, 200, 300];
type View = { balance: boolean; dueDate: boolean; invoiceNumber: boolean; rows: number };
const DEFAULT_VIEW: View = { balance: false, dueDate: false, invoiceNumber: true, rows: 100 };
type SortKey = "date" | "number" | "customer" | "amount" | "status";

function dateRange(preset: string, today: string): { from: string; to: string } | null {
  if (preset === "all_dates") return null;
  if (preset === "last_3_months") {
    const d = new Date(`${today}T00:00:00`);
    d.setMonth(d.getMonth() - 3);
    return { from: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, to: today };
  }
  return presetRange(preset, new Date(`${today}T00:00:00`));
}

/** Where an invoice stands for the list: QuickBooks' status text, and a rank for sorting by it. */
function standing(invoice: Invoice, today: string): { label: string; tone: "overdue" | "paid" | "void" | "plain"; rank: number; extra?: string } {
  if (invoice.status === "VOID") return { label: "Voided", tone: "void", rank: 4 };
  if (invoice.status === "PAID") return { label: "Paid", tone: "paid", rank: 3 };
  const { label, overdue } = dueStatus(invoice.dueDate, today);
  return { label, tone: overdue ? "overdue" : "plain", rank: overdue ? 0 : 1, extra: invoice.paidAmount > 0 ? "Partially paid" : undefined };
}

/** The invoice list once there are invoices: summary bar, Status and Date filters, batch actions, the table with its settings. */
export function InvoiceList() {
  const router = useRouter();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const { customers, productsServices, invoices, removeInvoice, voidInvoice, refreshInvoices } = useSalesData();
  const today = localTodayIso();
  const viewKey = activeCompany ? companyScopedKey(activeCompany.name, "invoice-list-view") : "newgl:phase1:pending:invoice-list-view";
  const [saved, setSaved] = usePersistedJSON<View>(viewKey, DEFAULT_VIEW);
  const [view, setView] = useState<View>({ ...DEFAULT_VIEW, ...saved });
  useEffect(() => setView({ ...DEFAULT_VIEW, ...saved }), [saved]);
  const [statusFilter, setStatusFilter] = useUrlState("status", "all");
  const [datePreset, setDatePreset] = useUrlState("date", "last_3_months");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "status", dir: "asc" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [barOpen, setBarOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [activityFor, setActivityFor] = useState<Invoice | null>(null);
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const away = (e: MouseEvent) => { if (!settingsRef.current?.contains(e.target as Node)) setSettingsOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [settingsOpen]);

  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? "Unknown customer";
  const range = dateRange(datePreset, today);
  const rows = useMemo(() => {
    const list = invoices
      .filter((i) => !range || (i.invoiceDate >= range.from && i.invoiceDate <= range.to))
      .filter((i) => {
        if (statusFilter === "all") return true;
        if (statusFilter === "paid") return i.status === "PAID";
        if (statusFilter === "void") return i.status === "VOID";
        if (i.status !== "OPEN") return false;
        return statusFilter === "overdue" ? i.dueDate < today : i.dueDate >= today;
      });
    const value = (i: Invoice): string | number => (sort.key === "date" ? i.invoiceDate : sort.key === "number" ? Number(i.invoiceNumber) || (i.invoiceNumber ?? "") : sort.key === "customer" ? customerName(i.customerId).toLowerCase() : sort.key === "amount" ? i.amount : standing(i, today).rank);
    return list.sort((a, b) => {
      const x = value(a), y = value(b);
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return (c !== 0 ? c * (sort.dir === "asc" ? 1 : -1) : b.invoiceDate.localeCompare(a.invoiceDate));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, statusFilter, datePreset, sort, customers]);
  const pageCount = Math.max(1, Math.ceil(rows.length / view.rows));
  const current = Math.min(page, pageCount);
  const shown = rows.slice((current - 1) * view.rows, current * view.rows);
  const first = rows.length === 0 ? 0 : (current - 1) * view.rows + 1;
  const allShown = shown.length > 0 && shown.every((i) => selected.has(i.id));
  const chosen = invoices.filter((i) => selected.has(i.id));

  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  const tickInvoice = useRangeSelect(useMemo(() => shown.map((i) => i.id), [shown]), setSelected);
  const toggle = (id: string) => setSelected((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const dirty = view.balance !== saved.balance || view.dueDate !== saved.dueDate || view.invoiceNumber !== saved.invoiceNumber || view.rows !== saved.rows;

  async function postedHtml(invoice: Invoice): Promise<string> {
    if (!invoice.postedTransactionId) throw new Error("This invoice has no posted entry to print yet.");
    const services = getServiceContainer();
    const [txn, accounts] = await Promise.all([services.transactionService.getTransactionById(invoice.postedTransactionId), services.accountService.listAccounts()]);
    return transactionPrintHtml(txn, accounts, activeCompany?.label || activeCompany?.name || "", "document", new Map(productsServices.map((p) => [p.id, p.name])));
  }
  async function print(invoice: Invoice) {
    try { printHtml(await postedHtml(invoice)); } catch (err) { toast({ variant: "error", title: "Could not print", description: err instanceof Error ? err.message : undefined }); }
  }
  async function send(invoice: Invoice) {
    try {
      const customer = customers.find((c) => c.id === invoice.customerId);
      const company = activeCompany?.label || activeCompany?.name || "";
      setEmailRequest({
        kind: "INVOICE", relatedId: invoice.id, to: customer?.email ?? "",
        subject: `Invoice ${invoice.invoiceNumber ?? ""} from ${company}`.replace("  ", " "),
        message: `Hi ${customer?.name ?? ""},\n\nHere's your invoice ${invoice.invoiceNumber ?? ""} for ${money(invoice.amount)}, due ${invoice.dueDate}.\n\nThank you for your business.`,
        summary: `Invoice ${invoice.invoiceNumber ?? ""}, ${money(invoice.amount)}`, html: await postedHtml(invoice)
      });
    } catch (err) { toast({ variant: "error", title: "Could not prepare the email", description: err instanceof Error ? err.message : undefined }); }
  }
  function duplicate(invoice: Invoice) {
    const lines = (invoice.lines ?? []).map((l) => ({ ...l }));
    window.localStorage.setItem(COPY_TO_KEYS.invoice, JSON.stringify({ memo: invoice.memo ?? "", customer: invoice.customerId, lines: lines.length ? lines : [{ description: invoice.memo ?? "", amount: invoice.amount }] }));
    router.push("/invoice?copy=1");
  }
  async function voidOne(invoice: Invoice) {
    const ok = await requestConfirmation({ title: "Void this invoice?", message: `Invoice ${invoice.invoiceNumber ?? ""} stays on file as voided, its entry in the books is voided, and any stock goes back. This can't be undone.`, confirmLabel: "Void", cancelLabel: "Cancel", warning: true });
    if (!ok) return;
    try { await voidInvoice(invoice.id); toast({ variant: "success", title: "Invoice voided" }); } catch (err) { toast({ variant: "error", title: "Could not void this invoice", description: err instanceof Error ? err.message : undefined }); }
  }
  async function deleteMany(list: Invoice[]) {
    const ok = await requestConfirmation({ title: list.length === 1 ? "Delete this invoice?" : `Delete ${list.length} invoices?`, message: "Their entries in the books are voided and the invoices are removed. This can't be undone.", confirmLabel: "Delete", cancelLabel: "Cancel", warning: true });
    if (!ok) return;
    let failed = 0;
    for (const invoice of list) { try { await removeInvoice(invoice.id); } catch { failed += 1; } }
    setSelected(new Set());
    toast(failed ? { variant: "error", title: `${failed} could not be deleted`, description: "Invoices with payments can't be deleted." } : { variant: "success", title: list.length === 1 ? "Invoice deleted" : "Invoices deleted" });
  }
  async function voidMany(list: Invoice[]) {
    const ok = await requestConfirmation({ title: `Void ${list.length} invoice${list.length === 1 ? "" : "s"}?`, message: "They stay on file as voided and their entries in the books are voided. This can't be undone.", confirmLabel: "Void", cancelLabel: "Cancel", warning: true });
    if (!ok) return;
    let failed = 0;
    for (const invoice of list) { if (invoice.status === "VOID") continue; try { await voidInvoice(invoice.id); } catch { failed += 1; } }
    setSelected(new Set());
    toast(failed ? { variant: "error", title: `${failed} could not be voided`, description: "Invoices with payments can't be voided." } : { variant: "success", title: "Invoices voided" });
  }

  // Summary bar: what is still owed in the last 365 days, and what was paid on invoices of the last 30.
  const yearAgo = dateRange("last_12_months", today)?.from ?? "";
  const monthAgo = dateRange("last_30_days", today)?.from ?? "";
  const unpaid = invoices.filter((i) => i.status === "OPEN" && i.invoiceDate >= yearAgo);
  const overdue = unpaid.filter((i) => i.dueDate < today).reduce((s, i) => s + i.openBalance, 0);
  const notDue = unpaid.filter((i) => i.dueDate >= today).reduce((s, i) => s + i.openBalance, 0);
  const paid = invoices.filter((i) => i.status !== "VOID" && i.invoiceDate >= monthAgo).reduce((s, i) => s + i.paidAmount, 0);
  const share = (a: number, b: number) => (a + b > 0 ? (a / (a + b)) * 100 : 50);

  const TH = "px-3 py-4 text-left text-base font-semibold text-[var(--color-text-global)]";
  const header = (key: SortKey, label: string, right = false) => (
    <th className={`${TH} ${right ? "text-right" : ""}`}>
      <button type="button" onClick={() => sortBy(key)} className="inline-flex items-center gap-1 font-semibold">
        {label}{sort.key === key ? (sort.dir === "asc" ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />) : null}
      </button>
    </th>
  );
  const select = "h-[46px] w-full appearance-none rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] pl-3 pr-9 text-base text-[var(--color-input-text)]";
  const pager = "px-3 text-base text-[var(--color-link-action)] disabled:text-[var(--color-text-disabled)] disabled:opacity-60";

  return (
    <>
      <PageBreadcrumb section="Sales &amp; Get Paid" title="Invoices" />
      <h1 className={`${PAGE_TITLE_CLASS} mb-6`}>Invoices</h1>

      <div className="mb-3 flex justify-end">
        <button type="button" aria-label={barOpen ? "Hide the summary" : "Show the summary"} onClick={() => setBarOpen((v) => !v)} className="text-[var(--color-text-global)]">
          {barOpen ? <ChevronUp className="h-6 w-6" aria-hidden="true" /> : <ChevronDown className="h-6 w-6" aria-hidden="true" />}
        </button>
      </div>
      {barOpen ? (
        <div className="mb-8 grid gap-12 px-12 md:grid-cols-2">
          <div>
            <p className="mb-6 text-lg text-[var(--color-text-primary)]"><strong className="text-[var(--color-text-global)]">{money(overdue + notDue)} Unpaid</strong>&nbsp;&nbsp;Last 365 days</p>
            <div className="mb-2 flex justify-between text-base text-[var(--color-text-primary)]"><span>Overdue{overdue ? <b className="block text-xl text-[var(--color-text-global)]">{money(overdue)}</b> : null}</span><span className="text-right">Not due yet{notDue ? <b className="block text-xl text-[var(--color-text-global)]">{money(notDue)}</b> : null}</span></div>
            <div className="flex h-[30px] overflow-hidden rounded"><div className="bg-[#e46c1f]" style={{ width: `${share(overdue, notDue)}%` }} /><div className="flex-1 bg-[#ced4dc]" /></div>
          </div>
          <div>
            <p className="mb-6 text-lg text-[var(--color-text-primary)]"><strong className="text-[var(--color-text-global)]">{money(paid)} Paid</strong>&nbsp;&nbsp;Last 30 days</p>
            <div className="mb-2 flex justify-between text-base text-[var(--color-text-primary)]"><span>Not deposited</span><span>Deposited{paid ? <b className="block text-right text-xl text-[var(--color-text-global)]">{money(paid)}</b> : null}</span></div>
            <div className="flex h-[30px] overflow-hidden rounded"><div className="bg-[#3ad65a]" style={{ width: paid > 0 ? "0%" : "50%" }} /><div className="flex-1 bg-[#00a63e]" /></div>
          </div>
        </div>
      ) : null}

      <div className="mb-6 border-b border-[var(--color-divider-tertiary)]"><span className="inline-block border-b-[3px] border-[var(--color-qbo-green)] px-4 pb-3 text-xl text-[var(--color-text-global)]">All invoices</span></div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <DropdownMenu
          align="left"
          trigger={(p) => <button type="button" {...p} disabled={chosen.length === 0} className="inline-flex h-[46px] items-center gap-2 rounded border border-[var(--color-input-border-primary)] px-4 text-lg text-[var(--color-text-global)] disabled:text-[var(--color-text-disabled)]">Batch actions <ChevronDown className="h-4 w-4" aria-hidden="true" /></button>}
          items={[{ label: "Void", onSelect: () => void voidMany(chosen) }, { label: "Delete", onSelect: () => void deleteMany(chosen) }]}
        />
        <label className="w-[280px] text-base text-[var(--color-text-primary)]">Status
          <span className="relative block"><select aria-label="Status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className={select}>{STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" /></span>
        </label>
        <label className="w-[280px] text-base text-[var(--color-text-primary)]">Date
          <span className="relative block"><select aria-label="Date" value={datePreset} onChange={(e) => { setDatePreset(e.target.value); setPage(1); }} className={select}>{DATE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" /></span>
        </label>
        <div className="ml-auto flex">
          <button type="button" onClick={() => router.push("/invoice")} className={`${QBO_SPLIT_MAIN_BUTTON} !h-[46px] !text-lg`}>Create invoice</button>
          <DropdownMenu trigger={(p) => <button type="button" aria-label="More invoice actions" {...p} className={`${QBO_SPLIT_TOGGLE_BUTTON} !h-[46px]`}><ChevronDown className="h-5 w-5" aria-hidden="true" /></button>} items={[{ label: "Import invoices", onSelect: () => toast({ variant: "info", title: "Importing invoices isn't available yet" }), disabled: true }]} />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse">
          <thead className="border-b-2 border-[var(--color-divider-tertiary)]">
            <tr>
              <th className="w-12 px-3"><Checkbox checked={allShown} onChange={() => setSelected(allShown ? new Set() : new Set(shown.map((i) => i.id)))} aria-label="Select all invoices" /></th>
              {header("date", "Date")}
              {view.invoiceNumber ? header("number", "No.") : null}
              {header("customer", "Customer")}
              {view.dueDate ? <th className={TH}>Due date</th> : null}
              {header("amount", "Amount", true)}
              {view.balance ? <th className={`${TH} text-right`}>Balance</th> : null}
              {header("status", "Status")}
              <th className={`${TH} text-right`}>
                <span ref={settingsRef} className="relative inline-flex items-center gap-4">
                  Action
                  <button type="button" aria-label="Table settings" onClick={() => setSettingsOpen((v) => !v)} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)]"><Settings className="h-6 w-6" aria-hidden="true" /></button>
                  {settingsOpen ? (
                    <div className="absolute right-0 top-full z-30 mt-2 w-[330px] rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5 text-left font-normal shadow-lg">
                      <p className="mb-3 text-lg text-[var(--color-text-global)]">Columns</p>
                      {([["invoiceNumber", "Invoice number"], ["balance", "Balance"], ["dueDate", "Due date"]] as const).map(([key, label]) => (
                        <label key={key} className="mb-3 flex items-center gap-3 text-lg text-[var(--color-text-global)]"><Checkbox checked={view[key]} onChange={() => setView((v) => ({ ...v, [key]: !v[key] }))} aria-label={label} />{label}</label>
                      ))}
                      <p className="mb-3 mt-5 text-lg text-[var(--color-text-global)]">Rows</p>
                      {ROW_OPTIONS.map((n) => (
                        <label key={n} className="mb-3 flex items-center gap-3 text-lg text-[var(--color-text-global)]"><input type="radio" name="invoice-rows" checked={view.rows === n} onChange={() => { setView((v) => ({ ...v, rows: n })); setPage(1); }} className="h-5 w-5 accent-[#2d6b5a]" />{n}</label>
                      ))}
                      <div className="flex justify-end"><button type="button" disabled={!dirty} onClick={() => { setSaved(view); setSettingsOpen(false); }} className="rounded bg-[var(--color-qbo-green)] px-4 py-2 text-base text-white disabled:bg-[#8da39b]">Save as default</button></div>
                    </div>
                  ) : null}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={9} className="px-3 py-10 text-center text-base text-[var(--color-text-primary)]">No invoices match these filters.</td></tr>
            ) : shown.map((invoice) => {
              const st = standing(invoice, today);
              const open = invoice.status === "OPEN";
              const voided = invoice.status === "VOID";
              return (
                <tr key={invoice.id} className="border-b border-[var(--color-divider-tertiary)] text-base text-[var(--color-text-primary)] hover:bg-[var(--color-table-row-hover)]">
                  <td className="px-3 py-4"><Checkbox checked={selected.has(invoice.id)} onMouseDown={keepShiftClick} onChange={(e) => tickInvoice(invoice.id, e.target.checked, e)} aria-label={`Select invoice ${invoice.invoiceNumber ?? ""}`} /></td>
                  <td className="px-3 py-4">{formatUsDate(invoice.invoiceDate)}</td>
                  {view.invoiceNumber ? <td className="px-3 py-4">{invoice.invoiceNumber ?? ""}</td> : null}
                  <td className="px-3 py-4">{customerName(invoice.customerId)}</td>
                  {view.dueDate ? <td className="px-3 py-4">{formatUsDate(invoice.dueDate)}</td> : null}
                  <td className="px-3 py-4 text-right">{money(voided ? 0 : invoice.amount)}</td>
                  {view.balance ? <td className="px-3 py-4 text-right">{money(voided ? 0 : invoice.openBalance)}</td> : null}
                  <td className="px-3 py-4">
                    <span className={`inline-flex items-center gap-2 ${st.tone === "overdue" ? "text-[var(--color-negative)]" : ""}`}>
                      {st.tone === "paid" ? <CheckCircle2 className="h-6 w-6 fill-[#0b6b57] text-white" aria-hidden="true" /> : null}
                      <span>{st.label}{st.extra ? <span className="block text-sm text-[var(--color-text-primary)]">{st.extra}</span> : null}{st.tone === "paid" && paymentReferences(invoice.payments) ? <span className="block text-sm text-[var(--color-text-primary)]">Payment ref {paymentReferences(invoice.payments)}</span> : null}</span>
                    </span>
                  </td>
                  <td className="px-3 py-4 text-right">
                    <span className="inline-flex items-center gap-1 text-[#0a5fa8] dark:text-[var(--color-link-action)]">
                      {open ? (
                        <button type="button" onClick={() => router.push(`/recvpayment?customer=${encodeURIComponent(customerName(invoice.customerId))}`)} className="hover:underline">Receive payment</button>
                      ) : (
                        <>
                          <button type="button" onClick={() => router.push(`/invoice?txnId=${invoice.id}`)} className="hover:underline">View/Edit</button>
                          {!voided ? <><span className="mx-2 h-5 border-l border-[var(--color-divider-tertiary)]" aria-hidden="true" /><button type="button" onClick={() => void print(invoice)} className="hover:underline">Print</button></> : null}
                        </>
                      )}
                      <DropdownMenu
                        trigger={(p) => <button type="button" aria-label={`More actions for invoice ${invoice.invoiceNumber ?? ""}`} {...p} className="ml-2 border-l border-[var(--color-divider-tertiary)] pl-3 text-[var(--color-qbo-green)]"><ChevronDown className="h-5 w-5 fill-current" aria-hidden="true" /></button>}
                        items={[
                          { label: "View/Edit", onSelect: () => router.push(`/invoice?txnId=${invoice.id}`) },
                          { label: "Duplicate", onSelect: () => duplicate(invoice) },
                          ...(voided ? [] : [{ label: externalServices.email ? "Send" : "Send (email isn't switched on yet)", disabled: !externalServices.email, onSelect: () => void send(invoice) }]),
                          ...(open ? [{ label: externalServices.payments ? "Share invoice link" : "Share invoice link (card payments aren't switched on yet)", disabled: !externalServices.payments, onSelect: () => setLinkFor(invoice.id) }] : []),
                          ...(open ? [{ label: "Print", onSelect: () => void print(invoice) }] : []),
                          ...(voided || invoice.status === "PAID" ? [] : [{ label: "Void", onSelect: () => void voidOne(invoice) }]),
                          { label: "Delete", onSelect: () => void deleteMany([invoice]) },
                          { label: "View activity", onSelect: () => setActivityFor(invoice) }
                        ]}
                      />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-8 flex items-center justify-end gap-2">
        <button type="button" className={pager} disabled={current === 1} onClick={() => setPage(1)}>First</button>
        <button type="button" className={pager} disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
        <span className="px-3 text-base text-[var(--color-text-global)]">{first}–{Math.min(current * view.rows, rows.length)} of {rows.length}</span>
        <button type="button" className={pager} disabled={current === pageCount} onClick={() => setPage(current + 1)}>Next</button>
        <button type="button" className={pager} disabled={current === pageCount} onClick={() => setPage(pageCount)}>Last</button>
      </div>

      {linkFor ? <PaymentLinkDialog invoiceId={linkFor} onClose={() => setLinkFor(null)} /> : null}
      <SendEmailDialog request={emailRequest} onClose={() => { setEmailRequest(null); void refreshInvoices(); }} />
      <Modal open={activityFor !== null} onClose={() => setActivityFor(null)} title={activityFor ? `Activity: invoice ${activityFor.invoiceNumber ?? ""}` : "Activity"} size="md">
        {activityFor ? (
          <ul className="space-y-3 text-sm text-[var(--color-text-primary)]">
            <li><Check className="mr-2 inline h-4 w-4" aria-hidden="true" />Created {new Date(activityFor.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</li>
            {activityFor.payments.map((p) => <li key={p.transactionId + p.amount}><Check className="mr-2 inline h-4 w-4" aria-hidden="true" />Payment of {money(p.amount)} applied{p.reference ? `, ref ${p.reference}` : ""}</li>)}
            {activityFor.status === "VOID" ? <li><Check className="mr-2 inline h-4 w-4" aria-hidden="true" />Voided</li> : null}
          </ul>
        ) : null}
      </Modal>
    </>
  );
}
