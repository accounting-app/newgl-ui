"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import type { CreateInvoiceInput } from "@/lib/services/invoices-service";
import { useRouter, useSearchParams } from "next/navigation";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { formatUsDate } from "@/shared/utils/date";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { InvoiceAssistantModal } from "@/components/sales/invoice-assistant-modal";
import { ArrowDown, ChevronDown, FileText, MoreVertical, Printer, Settings, Sparkles, MessageSquarePlus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { useCompany } from "@/lib/company/company-provider";
import { FULL_FORM_PATHS, copyFormHref } from "@/lib/accounting/full-form-paths";
import { SALES_KIND_LABEL, dateRangeFor, filterSales, salesRows, salesSummary, type SaleStatus, type SalesKind, type SalesRow } from "@/lib/sales/sales-transactions";
import { printHtml, transactionPrintHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Transaction } from "@/modules/accounting/domain/models";
import { localTodayIso } from "@/shared/utils/date";
import { InvoiceFormDrawer } from "@/components/sales/invoice-form-drawer";
import { useSalesData } from "@/components/sales/use-sales-data";
import { useUrlState, withParams } from "@/lib/url-state";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const TYPE_PARAM: Record<string, SalesKind | "all"> = { all: "all", invoice: "INVOICE", salesreceipt: "SALES_RECEIPT", payment: "RECEIVE_PAYMENT", creditmemo: "CREDIT_MEMO", refund: "REFUND", estimate: "ESTIMATE" };
const paramForType = (type: SalesKind | "all") => Object.entries(TYPE_PARAM).find(([, value]) => value === type)?.[0] ?? "all";
const DATE_CHOICES = [
  { value: "d-30", label: "Last 30 days" },
  { value: "today", label: "Today" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-quarter", label: "This quarter" },
  { value: "this-year", label: "This year" },
  { value: "last-year", label: "Last year" },
  { value: "all", label: "All dates" }
];
const STATUS_LABEL: Record<SaleStatus, string> = { all: "All statuses", open: "Open", overdue: "Overdue", paid: "Paid" };
const DELIVERY_LABEL: Record<string, string> = { "": "Delivery method", PRINT_LATER: "Print later", SEND_LATER: "Send later" };
const PAGE_SIZE = 50;
const HEAD = "px-3 py-4 text-left align-middle text-[15px] font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-[17px] align-middle text-[15px] text-[var(--color-text-global)]";
const TEXT_MENU = "inline-flex items-center gap-1.5 text-[14px] text-[var(--color-text-global)] hover:underline";

// The combined sales ledger -- every invoice, estimate, sales receipt, payment, credit and refund in one list,
// with QuickBooks' summary bar and filters. The address keeps the filters (?saleType=all&status=open&date=d-30),
// so the funnel cards on the overview can open it already filtered.
// Shows the reference's first-run hero until there's at least one of them.
export function SalesTransactionsPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { customers, productsServices, invoices, estimates, addInvoice, addCustomer } = useSalesData();
  const router = useRouter();
  const params = useSearchParams();
  const [showInvoiceDrawer, setShowInvoiceDrawer] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);

  const customerNameById = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [type, setType] = useState<SalesKind | "all">(TYPE_PARAM[params.get("saleType") ?? "all"] ?? "all");
  const [status, setStatus] = useState<SaleStatus>(["open", "overdue", "paid"].includes(params.get("status") ?? "") ? (params.get("status") as SaleStatus) : "all");
  const [dateCode, setDateCode] = useState(params.get("date") ?? "d-30");
  const [customer, setCustomer] = useState("");
  const [delivery, setDelivery] = useUrlState("delivery", "");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [newestFirst, setNewestFirst] = useState(true);
  const [showMemo, setShowMemo] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const today = localTodayIso();

  useEffect(() => {
    services.transactionService.listTransactions().then(setTransactions).catch(() => {
      setTransactions([]);
      toast({ variant: "error", title: "Sales receipts, payments and refunds couldn't be loaded" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services, activeCompany?.name]);
  // Keep the filters in the address, so the page can be shared or reloaded as it is.
  useEffect(() => {
    const path = withParams(`${window.location.pathname}${window.location.search}`, [{ name: "saleType", value: paramForType(type) }, { name: "status", value: status }, { name: "date", value: dateCode }]);
    window.history.replaceState(null, "", path);
    setPage(0);
  }, [type, status, dateCode]);

  const rows = useMemo(() => salesRows(invoices, transactions ?? [], customerNameById, today, estimates), [invoices, transactions, customerNameById, today, estimates]);
  const summary = useMemo(() => salesSummary(rows, today), [rows, today]);
  const filtered = useMemo(() => {
    const list = filterSales(rows, { type, status, range: dateRangeFor(dateCode, today), customer, delivery, errors: errorsOnly });
    return newestFirst ? list : [...list].reverse();
  }, [rows, type, status, dateCode, today, customer, delivery, errorsOnly, newestFirst]);
  const pageRows = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const total = filtered.reduce((sum, row) => sum + row.amount, 0);

  async function handleSaveInvoice(input: CreateInvoiceInput) {
    try {
      await addInvoice(input);
      setShowInvoiceDrawer(false);
      toast({ variant: "success", title: "Invoice created" });
    } catch (err) {
      toast({ variant: "error", title: "Could not create this invoice", description: err instanceof Error ? err.message : undefined });
    }
  }

  const openPath = (row: SalesRow) => {
    if (row.kind === "INVOICE") return `/invoice?txnId=${encodeURIComponent(row.recordId ?? row.id)}`;
    if (row.kind === "ESTIMATE") return "/all-apps/customer-hub/estimates";
    const path = FULL_FORM_PATHS[row.kind as Transaction["type"]] ?? "/all-apps/sales-get-paid/invoices";
    return `${path}?txnId=${encodeURIComponent(row.transactionId ?? row.id)}`;
  };

  async function printRow(row: SalesRow) {
    const invoice = row.kind === "INVOICE" ? invoices.find((i) => i.id === row.recordId) : undefined;
    const id = invoice?.postedTransactionId ?? row.transactionId;
    if (!id) return toast({ variant: "info", title: "There is nothing to print for this row yet" });
    try {
      const [txn, accounts] = await Promise.all([services.transactionService.getTransactionById(id), services.accountService.listAccounts()]);
      printHtml(transactionPrintHtml(txn, accounts, activeCompany?.label || activeCompany?.name || "", "document", new Map(productsServices.map((p) => [p.id, p.name]))));
    } catch (err) {
      toast({ variant: "error", title: "Could not print", description: err instanceof Error ? err.message : undefined });
    }
  }

  function exportCsv(list: SalesRow[]) {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const lines = [["Date", "Type", "No.", "Customer", "Memo", "Amount", "Status"], ...list.map((r) => [formatUsDate(r.date), SALES_KIND_LABEL[r.kind], r.number, r.customer, r.memo ?? "", r.amount.toFixed(2), r.status])];
    const url = URL.createObjectURL(new Blob([lines.map((l) => l.map(escape).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "sales-transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function printList(list: SalesRow[]) {
    const esc = (v: string) => v.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
    printHtml(`<h2>Sales transactions</h2><table border="1" cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:13px"><tr><th>Date</th><th>Type</th><th>No.</th><th>Customer</th><th>Memo</th><th>Amount</th><th>Status</th></tr>${list.map((r) => `<tr><td>${formatUsDate(r.date)}</td><td>${SALES_KIND_LABEL[r.kind]}</td><td>${esc(r.number)}</td><td>${esc(r.customer)}</td><td>${esc(r.memo ?? "")}</td><td align="right">${formatMoney(r.amount)}</td><td>${r.status}</td></tr>`).join("")}</table>`);
  }
  const selectedRows = filtered.filter((r) => picked.has(r.id));
  const tickPicked = useRangeSelect(useMemo(() => filtered.map((r) => r.id), [filtered]), setPicked);
  const togglePicked = (id: string) => setPicked((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  if (!activeCompany || transactions === null) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  if (rows.length === 0 && type === "all" && status === "all" && !params.get("status")) {
    return (
      <>
        <div className="flex flex-col gap-8 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="text-4xl font-semibold leading-tight text-[var(--color-text-global)]">Create and send invoices — then get paid</h2>
            <ul className="mt-5 flex flex-col gap-2 text-sm text-[var(--color-text-primary)]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
                Track every invoice you send in one place
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
                Keep customer and item details on hand for next time
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
                See at a glance what&apos;s unpaid and what&apos;s been paid
              </li>
            </ul>
            <div className="mt-6">
              <Button variant="primary" onClick={() => router.push("/invoice")}>Create an invoice</Button>
            </div>
          </div>
          <FileText className="hidden h-28 w-28 shrink-0 text-[var(--color-positive)] lg:block" aria-hidden="true" />
        </div>

        <div className="mt-8 border-t border-[var(--color-divider-tertiary)] pt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">Tips &amp; resources</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            <li>
              <button type="button" onClick={() => router.push("/invoice")} className="text-[var(--color-link-action)] hover:underline">
                Create and send invoices
              </button>
            </li>
            <li>
              <a href="/recvpayment" className="text-[var(--color-link-action)] hover:underline">
                Record a customer payment
              </a>
            </li>
          </ul>
        </div>

        {showInvoiceDrawer ? (
          <InvoiceFormDrawer customers={customers} productsServices={productsServices} onAddCustomer={addCustomer} onSave={handleSaveInvoice} onClose={() => setShowInvoiceDrawer(false)} />
        ) : null}
      </>
    );
  }

  const SEGMENTS = [
    { key: "estimates", label: "estimates", color: "#7cecff", value: summary.estimates, fixed: true, grow: 1, onPick: () => { setType("ESTIMATE"); setStatus("all"); setDateCode("all"); } },
    { key: "overdue", label: "overdue invoices", color: "#e36b1c", value: summary.overdue, fixed: true, grow: 1, onPick: () => { setType("all"); setStatus("overdue"); setDateCode("all"); } },
    { key: "open", label: "open invoices and credits", color: "#d3d7dc", value: summary.open, fixed: true, grow: 1, onPick: () => { setType("all"); setStatus("open"); setDateCode("all"); } },
    { key: "paid", label: "recently paid", color: "#00a84f", value: summary.paid, fixed: false, grow: 1, onPick: () => { setType("all"); setStatus("paid"); setDateCode("d-30"); } }
  ];

  // QuickBooks draws this page about 12% smaller than our usual sizes (same title, filters and rows at 0.88).
  return (
    <div style={{ zoom: 0.88 }}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Sales transactions</h1>
        <FeedbackButton className="flex items-center gap-2 text-lg text-[var(--color-text-global)] hover:underline"><MessageSquarePlus className="h-6 w-6" aria-hidden="true" />Give feedback</FeedbackButton>
      </div>

      <div className="flex gap-0 px-1">
        {SEGMENTS.map((seg) => (
          <button key={seg.key} type="button" onClick={seg.onPick} style={seg.fixed ? { flex: "0 0 266px" } : { flex: "1 1 0" }} className="min-w-0 pr-0.5 text-left" aria-label={`${seg.value.count} ${seg.label}`}>
            <span className="block text-[26px] leading-9 text-[var(--color-text-global)]">{formatMoney(seg.value.total)}</span>
            <span className="block whitespace-nowrap text-base text-[var(--color-text-global)]">{seg.value.count} {seg.label}</span>
            <span className="mt-3 block h-[30px] rounded-[3px]" style={{ backgroundColor: seg.color }} />
          </button>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <DropdownMenu
            align="left"
            items={[
              { label: "Print list", onSelect: () => printList(selectedRows), disabled: selectedRows.length === 0 },
              { label: "Export to CSV", onSelect: () => exportCsv(selectedRows), disabled: selectedRows.length === 0 }
            ]}
            trigger={(props) => (
              <button type="button" {...props} title={selectedRows.length ? undefined : "Tick the rows you want first"} className={`flex h-10 w-[170px] items-center justify-between rounded border border-[var(--color-input-border-primary)] px-3 text-base ${selectedRows.length ? "text-[var(--color-text-global)]" : "text-[var(--color-text-primary)]"}`}>
                Batch actions <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          />
          <div className="[&_label]:!text-base [&_label]:!text-[var(--color-text-primary)] [&_input]:!h-10 [&_input]:!text-base w-[235px]">
            <Select label="Type" value={type} onChange={(v) => setType(v as SalesKind | "all")} options={[{ value: "all", label: "All transactions" }, ...(Object.keys(SALES_KIND_LABEL) as SalesKind[]).map((id) => ({ value: id, label: SALES_KIND_LABEL[id] }))]} placeholder="" allowCustomValue={false} />
          </div>
          <div className="[&_label]:!text-base [&_label]:!text-[var(--color-text-primary)] [&_input]:!h-10 [&_input]:!text-base w-[235px]">
            <Select label="Date" value={dateCode} onChange={setDateCode} options={DATE_CHOICES} placeholder="" allowCustomValue={false} />
          </div>
          <div className="[&_label]:!text-base [&_label]:!text-[var(--color-text-primary)] [&_input]:!h-10 [&_input]:!text-base w-[275px]">
            <Select label="Customer" value={customer} onChange={setCustomer} options={[{ value: "", label: "All customers" }, ...customers.map((c) => ({ value: c.name, label: c.name }))]} placeholder="Search" allowCustomValue={false} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" disabled title="The invoice assistant needs an AI service. Coming later." onClick={() => setShowAssistant(true)} className="!h-10 !border-[#0b7a6a] !text-base">
            <Sparkles className="mr-2 h-5 w-5" aria-hidden="true" />Create invoice <span className="ml-2 rounded bg-[#0b7a6a] px-2 py-0.5 text-xs font-semibold text-white">BETA</span>
          </Button>
          <DropdownMenu
            items={[
              { label: "Invoice", onSelect: () => router.push("/invoice") },
              { label: "Receive payment", onSelect: () => router.push("/recvpayment") },
              { label: "Estimate", onSelect: () => router.push("/estimate") },
              { label: "Sales receipt", onSelect: () => router.push("/salesreceipt") },
              { label: "Credit memo", onSelect: () => router.push("/creditmemo") },
              { label: "Refund receipt", onSelect: () => router.push("/refundreceipt") }
            ]}
            trigger={(props) => (
              <button type="button" {...props} className="flex h-10 items-center gap-3 rounded bg-[#0b5d4b] px-4 text-base text-white hover:bg-[#094c3d]">New transaction <ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
            )}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-6 pl-[225px]">
        <DropdownMenu align="left" items={(Object.keys(STATUS_LABEL) as SaleStatus[]).map((id) => ({ label: STATUS_LABEL[id], onSelect: () => setStatus(id) }))} trigger={(props) => <button type="button" {...props} className={TEXT_MENU}>{STATUS_LABEL[status]}<ChevronDown className="h-4 w-4" aria-hidden="true" /></button>} />
        <DropdownMenu align="left" items={Object.keys(DELIVERY_LABEL).map((id) => ({ label: id === "" ? "All delivery methods" : DELIVERY_LABEL[id], onSelect: () => setDelivery(id) }))} trigger={(props) => <button type="button" {...props} className={TEXT_MENU}>{DELIVERY_LABEL[delivery]}<ChevronDown className="h-4 w-4" aria-hidden="true" /></button>} />
        <DropdownMenu align="left" items={[{ label: "All", onSelect: () => setErrorsOnly(false) }, { label: "Unapplied payments", onSelect: () => setErrorsOnly(true) }]} trigger={(props) => <button type="button" {...props} className={TEXT_MENU}>{errorsOnly ? "Errors: unapplied" : "Errors"}<ChevronDown className="h-4 w-4" aria-hidden="true" /></button>} />
      </div>

      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[1000px] border-collapse">
          <thead>
            <tr className="border-b-2 border-[var(--color-divider-tertiary)]">
              <th className={`${HEAD} w-10`}><input type="checkbox" aria-label="Select all" checked={pageRows.length > 0 && pageRows.every((r) => picked.has(r.id))} onChange={(e) => setPicked(e.target.checked ? new Set(pageRows.map((r) => r.id)) : new Set())} className="h-5 w-5" /></th>
              <th className={HEAD}><button type="button" onClick={() => setNewestFirst((v) => !v)} className="inline-flex items-center gap-1">Date <ArrowDown className={`h-4 w-4 transition-transform ${newestFirst ? "" : "rotate-180"}`} aria-hidden="true" /></button></th>
              <th className={HEAD}>Type</th>
              <th className={HEAD}>No.</th>
              <th className={HEAD}>Customer</th>
              {showMemo ? <th className={HEAD}>Memo</th> : null}
              <th className={`${HEAD} text-right`}>Amount</th>
              <th className={HEAD}>Status</th>
              <th className={`${HEAD} text-right`}>
                <span className="inline-flex items-center gap-3">
                  Action
                  <button type="button" aria-label="Print list" title="Print list" onClick={() => printList(filtered)}><Printer className="h-5 w-5" aria-hidden="true" /></button>
                  <button type="button" aria-label="Export to CSV" title="Export to CSV" onClick={() => exportCsv(filtered)}><Upload className="h-5 w-5" aria-hidden="true" /></button>
                  <DropdownMenu align="right" items={[{ label: "Print list", onSelect: () => printList(filtered) }, { label: "Export to CSV", onSelect: () => exportCsv(filtered) }]} trigger={(props) => <button type="button" {...props} aria-label="More list actions" title="More"><MoreVertical className="h-5 w-5" aria-hidden="true" /></button>} />
                  <button type="button" aria-label={showMemo ? "Hide the Memo column" : "Show the Memo column"} title={showMemo ? "Hide the Memo column" : "Show the Memo column"} onClick={() => setShowMemo((v) => !v)}><Settings className="h-5 w-5" aria-hidden="true" /></button>
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? <tr><td colSpan={9} className="py-14 text-center text-lg text-[var(--color-text-global)]">No matching sales transactions found.</td></tr> : null}
            {pageRows.map((row) => {
              const copy = row.transactionId ? copyFormHref(row.kind as Transaction["type"], row.transactionId) : null;
              const printable = row.kind === "INVOICE" || row.kind === "SALES_RECEIPT";
              return (
                <tr key={row.id} className="border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                  <td className={CELL}><input type="checkbox" aria-label={`Select ${SALES_KIND_LABEL[row.kind]} ${row.number}`} checked={picked.has(row.id)} onMouseDown={keepShiftClick} onChange={(e) => tickPicked(row.id, e.target.checked, e)} className="h-5 w-5" /></td>
                  <td className={CELL}>{formatUsDate(row.date).replace(/(\d{2})\/(\d{2})\/\d{2}(\d{2})/, "$1/$2/$3")}</td>
                  <td className={CELL}>{SALES_KIND_LABEL[row.kind]}</td>
                  <td className={CELL}>{row.number}</td>
                  <td className={CELL}>{row.customer}</td>
                  {showMemo ? <td className={`${CELL} max-w-[260px] truncate`}>{row.memo}</td> : null}
                  <td className={`${CELL} text-right`}>{formatMoney(row.amount)}</td>
                  <td className={CELL}>
                    {row.status === "Paid" ? <span className="inline-flex items-center gap-3"><span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0b6f5a] text-sm text-white">✓</span>Paid</span> : row.status}
                  </td>
                  <td className={`${CELL} text-right`}>
                    <span className="inline-flex items-center gap-3 text-[var(--color-link-action)]">
                      <Link href={openPath(row)} className="hover:underline">View/Edit</Link>
                      {printable ? <><span className="h-5 w-px bg-[var(--color-divider-tertiary)]" /><button type="button" onClick={() => void printRow(row)} className="hover:underline">Print</button></> : null}
                      {copy || printable ? (
                        <DropdownMenu
                          items={[
                            ...(copy ? [{ label: "Copy", onSelect: () => router.push(copy) }] : []),
                            ...(printable ? [{ label: "Print", onSelect: () => void printRow(row) }] : [])
                          ]}
                          trigger={(props) => <button type="button" {...props} aria-label="More actions" className="text-[#0b6f5a]">▾</button>}
                        />
                      ) : null}
                    </span>
                  </td>
                </tr>
              );
            })}
            {pageRows.length > 0 ? (
              <tr className="border-t-2 border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
                <td className={CELL} /><td className={CELL} />
                <td className={`${CELL} font-semibold`}>Total</td>
                <td className={CELL} /><td className={CELL} />
                {showMemo ? <td className={CELL} /> : null}
                <td className={`${CELL} text-right font-semibold`}>{formatMoney(total)}</td>
                <td className={CELL} /><td className={CELL} />
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="mt-8 flex items-center justify-end gap-8 pr-6 text-base">
        <button type="button" disabled={page === 0} onClick={() => setPage(0)} className="font-semibold text-[var(--color-link-action)] disabled:text-[var(--color-icon-secondary)]">First</button>
        <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="font-semibold text-[var(--color-link-action)] disabled:text-[var(--color-icon-secondary)]">Previous</button>
        <span className="text-[var(--color-text-global)]">{filtered.length === 0 ? "0 of 0" : `${page * PAGE_SIZE + 1}–${Math.min(filtered.length, (page + 1) * PAGE_SIZE)} of ${filtered.length}`}</span>
        <button type="button" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} className="font-semibold text-[var(--color-link-action)] disabled:text-[var(--color-icon-secondary)]">Next</button>
        <button type="button" disabled={page >= lastPage} onClick={() => setPage(lastPage)} className="font-semibold text-[var(--color-link-action)] disabled:text-[var(--color-icon-secondary)]">Last</button>
      </div>

      {showAssistant ? <InvoiceAssistantModal onClose={() => setShowAssistant(false)} /> : null}
      {showInvoiceDrawer ? (
        <InvoiceFormDrawer customers={customers} productsServices={productsServices} onAddCustomer={addCustomer} onSave={handleSaveInvoice} onClose={() => setShowInvoiceDrawer(false)} />
      ) : null}
    </div>
  );
}
