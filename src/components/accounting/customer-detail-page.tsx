"use client";

import { clearContactBalance } from "@/lib/vendors/inactive-adjustment";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { CustomerRecordList, CustomerRecordModal, type RecordKind, useCustomerRecords } from "@/components/accounting/customer-records";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, ClipboardList, FilePlus2, Filter, MessageSquareText, MessageSquareHeart, FileText, PanelLeftClose, PanelLeftOpen, Plus, Printer, Search, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { InputField } from "@/components/ui/input-field";
import { MergeVendorsModal } from "@/components/accounting/merge-vendors-modal";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { QBO_OUTLINE_BUTTON, QBO_OUTLINE_SPLIT_MAIN_BUTTON, QBO_OUTLINE_SPLIT_TOGGLE_BUTTON } from "@/components/ui/qbo-button-styles";
import { useToast } from "@/components/ui/toast/toast-context";
import { copiedContactFrom, stashCopiedContact } from "@/lib/contacts/copy-contact";
import { CustomerEditDrawer, type CustomerEditSection } from "@/components/accounting/customer-edit-drawer";
import { ContactAttachments } from "@/components/accounting/contact-attachments";
import type { UpdateCustomerInput } from "@/lib/services/customers-service";
import { BILL_TERMS } from "@/lib/accounting/bill-terms";
import { externalServices } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { CustomerStatementsPanel } from "@/components/accounting/customer-statements-panel";
import { ContactNotes } from "@/components/accounting/contact-notes";
import { useCompany } from "@/lib/company/company-provider";
import { createClient } from "@/lib/supabase/client";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { openingBalanceLocked } from "@/lib/contacts/opening-balance-lock";
import { packingSlipHtml, printHtml, transactionPrintHtml } from "@/lib/print/transaction-print";
import { useProductsServices } from "@/lib/hooks/use-products-services";
import { FULL_FORM_PATHS, copyFormHref } from "@/lib/accounting/full-form-paths";
import { balanceFor } from "@/lib/accounting/vendor-balance";
import { loadExtras, saveExtras, type ContactExtras, type ContactTask } from "@/lib/contacts/contact-extras";
import { useContactNotes, useContactTasks, useCustomFields } from "@/lib/hooks/use-contact-records";
import { confirmMakeInactive } from "@/lib/vendors/make-inactive";
import { useCustomers } from "@/lib/hooks/use-customers";
import { useInvoices } from "@/lib/hooks/use-invoices";
import { useReceivableBalances } from "@/lib/hooks/use-receivable-balances";
import { RECURRING_CHANGED_EVENT, describeSchedule, listRecurring, type RecurringTemplate } from "@/lib/services/recurring-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import type { Transaction } from "@/modules/accounting/domain/models";
import { useUrlState } from "@/lib/url-state";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const RECURRING_KIND_LABEL: Record<RecurringTemplate["kind"], string> = { EXPENSE: "Expense", CHECK: "Check", DEPOSIT: "Deposit", SALES_RECEIPT: "Sales Receipt", JOURNAL_ENTRY: "Journal Entry", BILL: "Bill", CREDIT_MEMO: "Credit Memo", VENDOR_CREDIT: "Vendor Credit", CREDIT_CARD_CREDIT: "Credit Card Credit" };
const RECURRING_MODE_LABEL: Record<RecurringTemplate["mode"], string> = { SCHEDULED: "Scheduled", REMINDER: "Reminder", UNSCHEDULED: "Unscheduled" };
const titleCase = (id: string) => id.toLowerCase().split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const AMOUNT = (t: Transaction) => t.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0);
// Money coming back out to the customer (a refund or a deposit that reverses one) is listed as a negative.
const SIGNED = (t: Transaction) => (t.type === "REFUND" || t.type === "DEPOSIT" || t.type === "CREDIT_MEMO" ? -AMOUNT(t) : AMOUNT(t));
const LINK = "text-[var(--color-link-action)]";
const PAGE_SIZE = 50;
type TxnStatus = { label: string; paid?: boolean };
const TH = "px-3 py-3 text-left text-[13px] font-semibold text-[var(--color-text-global)]";
const DATE_RANGES = [
  { value: "", label: "All" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "lastmonth", label: "Last month" },
  { value: "year", label: "This year" }
];
function inRange(iso: string, range: string): boolean {
  if (!range) return true;
  const now = new Date();
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (range === "30d") return d >= new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30) && d <= now;
  if (range === "month") return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (range === "lastmonth") {
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return d.getFullYear() === last.getFullYear() && d.getMonth() === last.getMonth();
  }
  return d.getFullYear() === now.getFullYear();
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

type SortKey = "name" | "balance";
const SORT_LABELS: Record<SortKey, string> = { name: "Name", balance: "Open balance" };
const TABS = ["Transaction List", "Activity Feed", "Statements", "Recurring Transactions", "Customer Details", "Late Fees", "Notes", "Tasks"] as const;
type Tab = (typeof TABS)[number];
const DELIVERY_LABEL: Record<string, string> = { PRINT_LATER: "Print later", SEND_LATER: "Send later", NONE: "Don't send" };

// QBO's customer detail screen (/customerdetail?nameId=...): the customer directory on the left; on the
// right the customer's card with a financial summary, and the Transaction List, Activity Feed, Statements,
// Recurring Transactions, Customer Details, Late Fees, Notes and Tasks tabs.
export function CustomerDetailPage() {
  const router = useRouter();
  const { toast } = useToast();
  const nameId = useSearchParams().get("nameId") ?? "";
  const services = useMemo(() => getServiceContainer(), []);
  const customers = useCustomers();
  const { items: invoices } = useInvoices();
  const { activeCompany } = useCompany();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const customer = customers.items.find((c) => c.id === nameId);

  const [tab, setTab] = useUrlState<Tab>("tab", "Transaction List", ["Transaction List", "Activity Feed", "Statements", "Recurring Transactions", "Customer Details", "Late Fees", "Notes", "Tasks"]);
  const [statementOpen, setStatementOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [recent, setRecent] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sortMenuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) setSortMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [sortMenuOpen]);
  const [directoryOpen, setDirectoryOpen] = useState(true);

  const [type, setType] = useUrlState("type", "");
  const [status, setStatus] = useUrlState("status", "");
  const [dateRange, setDateRange] = useUrlState("date", "");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [extras, setExtras] = useState<ContactExtras>({});
  const contactNotes = useContactNotes("customers", nameId);
  const contactTasks = useContactTasks("customers", nameId);
  const tasks = contactTasks.tasks;
  const [noteAuthor, setNoteAuthor] = useState("You");
  const [editing, setEditing] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [editSection, setEditSection] = useState<CustomerEditSection | undefined>(undefined);
  const customFields = useCustomFields("CUSTOMER");
  // Recurring templates saved for this customer (matched by the payee name, like the ledger does).
  const [recurring, setRecurring] = useState<RecurringTemplate[]>([]);
  const [recurringSearch, setRecurringSearch] = useState("");
  useEffect(() => {
    const load = () => void listRecurring().then(setRecurring).catch(() => setRecurring([]));
    load();
    window.addEventListener(RECURRING_CHANGED_EVENT, load);
    return () => window.removeEventListener(RECURRING_CHANGED_EVENT, load);
  }, []);
  const [taskOpen, setTaskOpen] = useState(false);
  const [records, setRecords] = useCustomerRecords();
  const [recordKind, setRecordKind] = useState<RecordKind | null>(null);
  // Recently viewed customers, newest first, kept in this browser.
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    services.transactionService.listTransactions({}).then(setTxns).catch(() => setTxns([]));
  }, [services]);
  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (data.user?.email) setNoteAuthor(data.user.email);
    });
  }, []);
  useEffect(() => {
    if (nameId) setExtras(loadExtras(nameId));
  }, [nameId]);
  useEffect(() => {
    if (!nameId) return;
    try {
      const stored: string[] = JSON.parse(window.localStorage.getItem("newgl:recent-customers") ?? "[]");
      const next = [nameId, ...stored.filter((id) => id !== nameId)].slice(0, 10);
      window.localStorage.setItem("newgl:recent-customers", JSON.stringify(next));
      setRecentIds(next);
    } catch {
      setRecentIds([nameId]);
    }
  }, [nameId]);

  // The shipping address and notes saved in this browser before the server had fields for them are moved to the customer, once.
  const migrated = useRef(new Set<string>());
  useEffect(() => {
    if (!customer || migrated.current.has(customer.id)) return;
    migrated.current.add(customer.id);
    const local = loadExtras(customer.id);
    const patch: UpdateCustomerInput = {};
    if (local.shipping && !customer.shippingAddress) {
      patch.shippingSameAsBilling = false;
      patch.shippingStreet1 = local.shipping;
    }
    if (local.notes && !customer.notes) patch.notes = local.notes;
    if (Object.keys(patch).length === 0) return;
    customers
      .update(customer.id, patch)
      .then(() => {
        const remaining: ContactExtras = { noteList: local.noteList, taskList: local.taskList };
        saveExtras(customer.id, remaining);
        setExtras(remaining);
      })
      .catch(() => migrated.current.delete(customer.id));
  }, [customer, customers]);

  const today = localTodayIso();
  const { balances } = useReceivableBalances();
  const balanceByCustomer = useMemo(() => new Map(customers.items.map((c) => [c.id, balanceFor(balances, c.name)])), [customers.items, balances]);
  const openBalance = balanceByCustomer.get(nameId) ?? 0;
  const overdue = invoices.filter((i) => i.customerId === nameId && i.status === "OPEN" && i.dueDate < today).reduce((sum, i) => sum + i.openBalance, 0);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const active = customers.items.filter((c) => c.status === "ACTIVE");
    const matches = active.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.email ?? "").toLowerCase().includes(q) || (c.phone ?? "").toLowerCase().includes(q) || (c.companyName ?? "").toLowerCase().includes(q));
    if (recent) {
      const order = new Map(recentIds.map((id, index) => [id, index]));
      return matches.filter((c) => order.has(c.id)).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    }
    const sign = sortDir === "asc" ? 1 : -1;
    return [...matches].sort((a, b) => (sortKey === "name" ? sign * a.name.localeCompare(b.name) : sign * ((balanceByCustomer.get(a.id) ?? 0) - (balanceByCustomer.get(b.id) ?? 0)) || a.name.localeCompare(b.name)));
  }, [customers.items, search, recent, recentIds, sortKey, sortDir, balanceByCustomer]);

  const mine = useMemo(() => (customer ? txns.filter((t) => t.payee === customer.name).sort((a, b) => b.transactionDate.localeCompare(a.transactionDate)) : []), [txns, customer]);
  const typeOptions = useMemo(() => [{ value: "", label: "All plus deposits" }, ...[...new Set(mine.map((t) => t.type))].map((t) => ({ value: t, label: titleCase(t) }))], [mine]);
  const shown = mine.filter((t) => (!type || t.type === type) && (!status || t.status === status) && inRange(t.transactionDate, dateRange));
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [type, status, dateRange, nameId]);
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = shown.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, shown.length);
  const outputRows = selected.size > 0 ? shown.filter((t) => selected.has(t.id)) : shown;
  const total = shown.reduce((sum, t) => sum + (t.status === "VOIDED" ? 0 : SIGNED(t)), 0);

  // QBO's Status column: invoices by what is owed, payments by whether they were applied, receipts and refunds are paid.
  const appliedPayments = useMemo(() => new Set(invoices.flatMap((i) => i.payments.map((p) => p.transactionId))), [invoices]);
  const invoiceByTxn = useMemo(() => new Map(invoices.filter((i) => i.postedTransactionId).map((i) => [i.postedTransactionId as string, i])), [invoices]);
  function statusOf(t: Transaction): TxnStatus | null {
    if (t.status === "VOIDED") return { label: "Voided" };
    const invoice = invoiceByTxn.get(t.id);
    if (invoice) return invoice.openBalance <= 0 ? { label: "Paid", paid: true } : { label: invoice.dueDate < today ? "Overdue" : "Open" };
    if (t.type === "RECEIVE_PAYMENT") return { label: appliedPayments.has(t.id) ? "Closed" : "Unapplied" };
    if (t.type === "SALES_RECEIPT" || t.type === "REFUND") return { label: "Paid", paid: true };
    return null;
  }
  const { items: products } = useProductsServices();
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  async function printTransaction(t: Transaction) {
    try {
      const [saved, accounts] = await Promise.all([services.transactionService.getTransactionById(t.id), services.accountService.listAccounts()]);
      printHtml(transactionPrintHtml(saved, accounts, activeCompany?.label || activeCompany?.name || "", "document", new Map(products.map((p) => [p.id, p.name]))));
    } catch (err) {
      toast({ variant: "error", title: "Could not print", description: err instanceof Error ? err.message : undefined });
    }
  }
  // Send: the same page Print shows, under a message, to the customer's email.
  async function emailTransaction(t: Transaction) {
    try {
      const [saved, accounts] = await Promise.all([services.transactionService.getTransactionById(t.id), services.accountService.listAccounts()]);
      const company = activeCompany?.label || activeCompany?.name || "";
      const invoice = invoiceByTxn.get(t.id);
      const number = saved.details?.number ?? saved.referenceNumber ?? "";
      const label = titleCase(t.type);
      setEmailRequest({
        kind: invoice ? "INVOICE" : t.type === "SALES_RECEIPT" ? "SALES_RECEIPT" : t.type === "RECEIVE_PAYMENT" ? "PAYMENT_RECEIPT" : "OTHER",
        relatedId: t.id,
        to: customer?.email ?? "",
        subject: `${label}${number ? ` ${number}` : ""} from ${company}`,
        message: `Hi ${customer?.name ?? ""},\n\nPlease find your ${label.toLowerCase()}${number ? ` ${number}` : ""} below.\n\nThank you for your business.`,
        summary: `${label}${number ? ` ${number}` : ""}, ${money(SIGNED(t))}`,
        html: transactionPrintHtml(saved, accounts, company, "document", new Map(products.map((p) => [p.id, p.name])))
      });
    } catch (err) {
      toast({ variant: "error", title: "Could not prepare the email", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function printPackingSlip(t: Transaction) {
    try {
      const [saved, accounts] = await Promise.all([services.transactionService.getTransactionById(t.id), services.accountService.listAccounts()]);
      printHtml(packingSlipHtml(saved, accounts, activeCompany?.label || activeCompany?.name || "", new Map(products.map((p) => [p.id, p.name]))));
    } catch (err) {
      toast({ variant: "error", title: "Could not print", description: err instanceof Error ? err.message : undefined });
    }
  }
  // QuickBooks shows a different menu for each kind of row: a payment can only be printed, voided or deleted;
  // a sales receipt or invoice can also print a packing slip; everything else gets the general menu.
  const rowMenuItems = (t: Transaction) => {
    const viewEdit = FULL_FORM_PATHS[t.type] ? [{ label: "View/Edit", onSelect: () => router.push(`${FULL_FORM_PATHS[t.type]}?txnId=${t.id}`) }] : [];
    const duplicate = { label: "Duplicate", disabled: copyFormHref(t.type, t.id) === null, onSelect: () => { const href = copyFormHref(t.type, t.id); if (href) router.push(href); } };
    const send = { label: externalServices.email ? "Send" : "Send (email isn't switched on yet)", disabled: !externalServices.email, onSelect: () => void emailTransaction(t) };
    const packingSlip = { label: "Print packing slip", onSelect: () => void printPackingSlip(t) };
    const voidItem = { label: "Void", disabled: t.status === "VOIDED", onSelect: () => void removeTransaction(t, "void") };
    const deleteItem = { label: "Delete", onSelect: () => void removeTransaction(t, "delete") };
    const activity = { label: "View activity", onSelect: () => setTab("Activity Feed") };
    if (t.type === "RECEIVE_PAYMENT") return [{ label: "Print", onSelect: () => void printTransaction(t) }, voidItem, deleteItem, activity];
    const sells = t.type === "SALES_RECEIPT" || (t.type === "JOURNAL_ENTRY" && Boolean(t.referenceNumber));
    return [...viewEdit, duplicate, send, ...(sells ? [packingSlip] : []), voidItem, deleteItem, activity];
  };

  function listData(): ListData {
    return {
      title: `${customer?.name ?? "Customer"} transactions`,
      columns: ["Date", "Type", "No.", "Customer", "Memo", "Amount", "Status"],
      rows: outputRows.map((t) => [formatUsDate(t.transactionDate), titleCase(t.type), t.referenceNumber ?? "", t.payee ?? "", t.memo ?? "", money(SIGNED(t)), statusOf(t)?.label ?? ""])
    };
  }
  async function removeTransaction(t: Transaction, kind: "void" | "delete") {
    const yes = await requestConfirmation({ warning: true, title: kind === "void" ? "Void transaction" : "Delete transaction", message: `Are you sure you want to ${kind} this transaction?`, confirmLabel: "Yes", cancelLabel: "No" });
    if (!yes) return;
    try {
      if (kind === "void") await services.transactionService.voidTransaction(t.id);
      else {
        const { registerEntries } = await services.registerService.getTransactionDetail(t.id);
        const entry = registerEntries.find((item) => item.accountId === t.sourceAccountId) ?? registerEntries[0];
        if (!entry) throw new Error("This transaction has no register entry to delete.");
        await services.registerService.deleteRegisterEntry(entry.id);
      }
      setTxns(await services.transactionService.listTransactions({}));
      toast({ variant: "success", title: kind === "void" ? "Transaction voided" : "Transaction deleted" });
    } catch (err) {
      toast({ variant: "error", title: `Could not ${kind} this transaction`, description: err instanceof Error ? err.message : undefined });
    }
  }
  async function makeInactive() {
    if (!customer) return;
    if (!(await confirmMakeInactive(openBalance !== 0 ? [customer.name] : [], "customer"))) return;
    try {
      // Clear the open balance with an adjusting journal entry first, so a failure leaves the customer as it was.
      if (openBalance !== 0) {
        const open = invoices.filter((i) => i.customerId === customer.id && i.status === "OPEN");
        const problem = await clearContactBalance(services, await services.accountService.listAccounts(), "customer", customer.name, openBalance, localTodayIso(), open);
        if (problem) return toast({ variant: "error", title: "Could not make inactive", description: problem });
      }
      await customers.update(customer.id, { status: "ARCHIVED" });
      toast({ variant: "success", title: "Customer made inactive" });
      router.push("/all-apps/customer-hub/customers");
    } catch (err) {
      toast({ variant: "error", title: "Could not make inactive", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (!customers.hydrated) return <p className="text-sm">Loading…</p>;
  const parentName = customers.items.find((c) => c.id === customer?.parentCustomerId)?.name;
  const dash = (value?: string) => (value && value.trim() !== "" ? value : "-");
  const addLink = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className={`text-base ${LINK} hover:underline`}>{label}</button>
  );
  const openEdit = () => { setEditSection(undefined); setEditing(true); };

  return (
    <div className="text-[var(--color-text-primary)]">
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/all-apps/customer-hub/customers" className={`flex items-center gap-1 text-lg ${LINK}`}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          Customers
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!customer}
            title="Opens the New vendor panel filled with this customer's info"
            onClick={() => {
              if (!customer) return;
              stashCopiedContact(copiedContactFrom(customer));
              router.push("/all-apps/expenses-bills/vendors?new=1&copy=1");
            }}
            className={`${QBO_OUTLINE_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Copy Info To Vendor
          </button>
          <button
            type="button"
            disabled={!customer}
            onClick={() => customer && router.push(`/report/builder?rptId=${crypto.randomUUID()}&type=temp&token=PANDL&title=${encodeURIComponent(`Profit And Loss ${customer.name}`)}&nameId=${encodeURIComponent(customer.id)}&kind=customer`)}
            className={`${QBO_OUTLINE_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Customer P&amp;L
          </button>
          <FeedbackButton className="flex items-center gap-2 text-base text-[var(--color-text-global)] hover:underline">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            Give feedback
          </FeedbackButton>
          <div className="inline-flex">
            <button type="button" onClick={openEdit} disabled={!customer} className={`${QBO_OUTLINE_SPLIT_MAIN_BUTTON} disabled:opacity-50`}>Edit</button>
            <DropdownMenu
              trigger={(props) => (
                <button type="button" {...props} disabled={!customer} aria-label="Edit menu" title="Edit menu" className={`${QBO_OUTLINE_SPLIT_TOGGLE_BUTTON} disabled:opacity-50`}>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              items={[
                { label: "Make inactive", onSelect: () => void makeInactive() },
                { label: "Merge contacts", onSelect: () => setMergeOpen(true) }
              ]}
            />
          </div>
          <DropdownMenu
            trigger={(props) => (
              <button type="button" {...props} disabled={!customer} className="inline-flex h-[37px] items-center gap-2 rounded-md bg-[var(--color-qbo-green)] px-4 text-base font-medium text-white hover:bg-[var(--color-qbo-green-hover)] disabled:opacity-50">
                New transaction <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            items={[
              { label: "Invoice", onSelect: () => router.push(`/all-apps/sales-get-paid/invoices?new=1&customer=${encodeURIComponent(nameId)}`) },
              { label: "Payment", onSelect: () => router.push("/recvpayment") },
              { label: "Recurring payment", onSelect: () => router.push(`/salesreceipt?recurring=1&customer=${encodeURIComponent(customer?.name ?? "")}`) },
              { label: "Estimate", onSelect: () => router.push("/all-apps/customer-hub/estimates") },
              { label: "Payment Link", disabled: true, onSelect: () => undefined },
              { label: "Sales Receipt", onSelect: () => router.push("/salesreceipt") },
              { label: "Refund Receipt", onSelect: () => router.push("/refundreceipt") },
              { label: "Credit memo", onSelect: () => router.push(`/creditmemo?payee=${encodeURIComponent(customer?.name ?? "")}`) },
              { label: "Statement", onSelect: () => { setTab("Statements"); setStatementOpen(true); } }
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        {directoryOpen ? (
          <aside className="sticky top-2 flex h-[calc(100vh-150px)] min-h-[420px] w-[310px] shrink-0 flex-col rounded-lg border border-[var(--color-container-border-secondary)] bg-[var(--color-container-background-primary)] p-3">
            <div className="mb-1 flex items-center justify-end gap-1">
              <button type="button" aria-label="Hide the customer list" title="Hide the customer list" onClick={() => setDirectoryOpen(false)} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]"><PanelLeftClose className="h-5 w-5" aria-hidden="true" /></button>
              <button type="button" aria-label="New customer" title="New customer" onClick={() => router.push("/all-apps/customer-hub/customers?new=1")} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]"><Plus className="h-5 w-5" aria-hidden="true" /></button>
            </div>
            <p className="mb-2 text-sm">Search by name or details</p>
            <label className="flex items-center gap-2 rounded-md border border-[var(--color-input-border-primary)] px-3 py-2">
              <Search className="h-5 w-5 text-[var(--color-icon-secondary)]" aria-hidden="true" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Search" className="w-full bg-transparent text-base outline-none" />
            </label>
            <div className="mt-3 flex items-center gap-2" ref={sortMenuRef}>
              <button
                type="button"
                aria-pressed={recent}
                onClick={() => setRecent((v) => !v)}
                className={`rounded-md px-3 py-1.5 text-base ${recent ? "bg-[var(--color-action-passive-subtle-hover)] text-[var(--color-text-global)]" : ""}`}
              >
                Recent
              </button>
              <div className="relative">
                <button type="button" onClick={() => { setSortMenuOpen((v) => !v); }} aria-haspopup="menu" aria-expanded={sortMenuOpen} className="flex items-center gap-1 px-2 py-1.5 text-base">
                  <span aria-hidden="true" className="text-[10px] leading-none">{sortDir === "asc" ? "▲" : "▼"}</span>
                  {SORT_LABELS[sortKey]}
                </button>
                {sortMenuOpen ? (
                  <div role="menu" className="absolute left-0 top-full z-30 mt-1 w-44 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                    {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                          else {
                            setSortKey(key);
                            setSortDir("asc");
                          }
                          setRecent(false);
                          setSortMenuOpen(false);
                        }}
                        className="block w-full px-4 py-2 text-left text-base text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                      >
                        {SORT_LABELS[key]}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            <p className="mt-3 border-t border-[var(--color-divider-tertiary)] pt-3 text-center text-sm">{recent ? "Recently viewed customers" : "All customers"}</p>
            <ul className="mt-1 min-h-0 flex-1 overflow-y-auto">
              {list.map((c) => (
                <li key={c.id}>
                  <Link href={`/customerdetail?nameId=${encodeURIComponent(c.id)}`} className={`block px-4 py-3 text-base ${c.id === nameId ? "bg-[var(--color-action-passive-subtle-hover)]" : "hover:bg-[var(--color-action-passive-subtle-hover)]"}`}>
                    <span className="block font-medium text-[var(--color-text-global)]">{c.name}</span>
                    <span className="block text-sm">{money(balanceByCustomer.get(c.id) ?? 0)}</span>
                  </Link>
                </li>
              ))}
              {list.length === 0 ? <li className="px-4 py-3 text-sm">No matches</li> : null}
            </ul>
          </aside>
        ) : (
          <button type="button" aria-label="Show the customer list" title="Show the customer list" onClick={() => setDirectoryOpen(true)} className="rounded-md border border-[var(--color-divider-tertiary)] p-2 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]"><PanelLeftOpen className="h-5 w-5" aria-hidden="true" /></button>
        )}

        <div className="min-w-[520px] flex-1">
          {!customer ? (
            <p className="rounded-lg bg-[var(--color-container-background-primary)] p-6 text-base">This customer couldn&apos;t be found. Pick one from the list.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-stretch gap-4">
                <section className="min-w-[420px] flex-1 rounded-lg border border-[var(--color-container-border-secondary)] bg-[var(--color-container-background-primary)] p-6">
                  <div className="flex gap-6">
                    <div className="flex w-[170px] shrink-0 flex-col items-center border-r border-[var(--color-divider-tertiary)] pr-6 text-center">
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-action-passive-subtle-hover)] text-xl text-[var(--color-text-global)]">{initials(customer.name)}</span>
                      <h1 className="mt-3 text-2xl text-[var(--color-text-global)]">{customer.name}</h1>
                      {customer.companyName ? <p className="text-sm">{customer.companyName}</p> : addLink("Add company name", openEdit)}
                      <div className="mt-3 flex gap-3">
                        <button type="button" aria-label="Create a note" title="Create a note" onClick={() => setTab("Notes")} className="rounded-full bg-[var(--color-action-passive-subtle-hover)] p-3 text-[var(--color-text-global)]"><FilePlus2 className="h-5 w-5" aria-hidden="true" /></button>
                        <button type="button" aria-label="Assign a task" title="Assign a task" onClick={() => { setTab("Tasks"); setTaskOpen(true); }} className="rounded-full bg-[var(--color-action-passive-subtle-hover)] p-3 text-[var(--color-text-global)]"><ClipboardList className="h-5 w-5" aria-hidden="true" /></button>
                      </div>
                    </div>
                    <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-5 text-sm">
                      <div><dt>Email</dt><dd className="text-base text-[var(--color-text-global)]">{customer.email ?? addLink("Add email", openEdit)}</dd></div>
                      <div><dt>Phone</dt><dd className="text-base text-[var(--color-text-global)]">{customer.phone ?? addLink("Add phone number", openEdit)}</dd></div>
                      <div><dt>Billing address</dt><dd className="text-base text-[var(--color-text-global)]">{customer.address ?? addLink("Add billing address", openEdit)}</dd></div>
                      <div><dt>Shipping address</dt><dd className="text-base text-[var(--color-text-global)]">{customer.shippingAddress ?? addLink("Add shipping address", openEdit)}</dd></div>
                      <div><dt>Notes</dt><dd className="text-base text-[var(--color-text-global)]">{customer.notes ?? addLink("Add notes", openEdit)}</dd></div>
                      <div>
                        <dt>Custom Fields</dt>
                        <dd className="text-base text-[var(--color-text-global)]">
                          {customFields.fields.map((field) => <p key={field.id} className="text-sm">{field.name}: {customer.customValues?.[field.id] || "-"}</p>)}
                          <button type="button" onClick={() => { setEditSection("custom"); setEditing(true); }} className={LINK} aria-label="Edit custom fields">✎</button>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </section>
                <section className="w-[250px] rounded-lg bg-[#e0ecfb] p-5 dark:bg-[#1d2b3f]">
                  <p className="mb-4 text-base font-semibold text-[var(--color-text-global)]">Financial summary</p>
                  <p className="flex items-center gap-2 text-base"><span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />Open Balance</p>
                  <p className="mb-4 text-2xl text-[var(--color-text-global)]">{money(openBalance)}</p>
                  <p className="flex items-center gap-2 text-base"><span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />Overdue payment</p>
                  <p className="text-2xl text-[var(--color-text-global)]">{money(overdue)}</p>
                </section>
              </div>

              <nav className="mt-6 flex flex-wrap gap-x-8 border-b border-[var(--color-divider-tertiary)]" aria-label="Customer sections">
                {TABS.map((t) => (
                  <button key={t} type="button" onClick={() => setTab(t)} className={`-mb-px flex items-center gap-2 border-b-2 px-1 pb-3 text-lg ${t === "Statements" ? "cursor-not-allowed border-transparent text-[var(--color-text-disabled)]" : tab === t ? "border-[var(--color-qbo-green)] text-[var(--color-text-global)]" : "border-transparent"}`}>
                    {t}
                    {t === "Tasks" ? <span className="rounded bg-pink-600 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-white">New</span> : null}
                  </button>
                ))}
              </nav>

              {tab === "Transaction List" ? (
                <div className="mt-8">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <DropdownMenu
                        trigger={(props) => (
                          <button type="button" {...props} className="flex h-10 items-center gap-2 rounded-md border border-[var(--color-qbo-green-border)] px-3 text-base text-[var(--color-text-disabled)]">
                            Batch actions <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        align="left"
                        items={[
                          { label: "Print list", disabled: shown.length === 0, onSelect: () => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.name)) },
                          { label: "Export list", disabled: shown.length === 0, onSelect: () => downloadCsv(listData(), `${customer.name}-transactions`) }
                        ]}
                      />
                      <div className="w-[200px]"><Select label="Type" value={type} onChange={setType} options={typeOptions} placeholder="All plus deposits" allowCustomValue={false} showCheckmark /></div>
                      <div className="w-[150px]"><Select label="Status" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, { value: "POSTED", label: "Posted" }, { value: "VOIDED", label: "Voided" }]} placeholder="All" allowCustomValue={false} optionSize="sm" /></div>
                      <div className="w-[170px]"><Select label="Date" value={dateRange} onChange={setDateRange} options={DATE_RANGES} placeholder="All" allowCustomValue={false} optionSize="sm" /></div>
                    </div>
                    <div className="flex items-center gap-4 text-base">
                      <Link href="/all-apps/recurring-transactions" className={`${LINK} hover:underline`}>View Recurring Templates</Link>
                      <FeedbackButton className={`flex items-center gap-2 ${LINK}`}><MessageSquareHeart className="h-5 w-5" aria-hidden="true" />Feedback</FeedbackButton>
                    </div>
                  </div>
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b-2 border-[var(--color-divider-tertiary)]">
                        <th className="w-10 px-3 py-3">
                          <input type="checkbox" className="qbo-checkbox" aria-label="Select all transactions on this page" disabled={pageRows.length === 0} checked={pageRows.length > 0 && pageRows.every((t) => selected.has(t.id))} onChange={(e) => setSelected(e.target.checked ? new Set(pageRows.map((t) => t.id)) : new Set())} />
                        </th>
                        <th className={TH}>Date ▾</th><th className={TH}>Type</th><th className={TH}>No.</th><th className={TH}>Customer</th><th className={TH}>Memo</th><th className={`${TH} text-right`}>Amount</th><th className={TH}>Status</th>
                        <th className={TH}>
                          <span className="flex items-center gap-2">
                            Action
                            <IconButton icon={Printer} label="Print" size="sm" disabled={shown.length === 0} onClick={() => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.name))} />
                            <IconButton icon={Share} label="Export" size="sm" disabled={shown.length === 0} onClick={() => downloadCsv(listData(), `${customer.name}-transactions`)} />
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((t) => (
                        <tr key={t.id} className="border-b border-[var(--color-divider-tertiary)]">
                          <td className="px-3 py-3"><input type="checkbox" className="qbo-checkbox" aria-label="Select transaction" checked={selected.has(t.id)} onChange={() => setSelected((cur) => { const next = new Set(cur); if (next.has(t.id)) next.delete(t.id); else next.add(t.id); return next; })} /></td>
                          <td className="whitespace-nowrap px-3 py-3">{formatUsDate(t.transactionDate)}</td>
                          <td className="px-3 py-3">{titleCase(t.type)}</td>
                          <td className="px-3 py-3">{t.referenceNumber ?? ""}</td>
                          <td className="px-3 py-3">{t.payee}</td>
                          <td className="px-3 py-3">{t.memo ?? ""}</td>
                          <td className="px-3 py-3 text-right">{money(SIGNED(t))}</td>
                          <td className="whitespace-nowrap px-3 py-3">
                            {(() => { const st = statusOf(t); return st ? <span className="flex items-center gap-2">{st.paid ? <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-qbo-green)] text-white"><Check className="h-3.5 w-3.5" /></span> : null}{st.label}</span> : null; })()}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-sm">
                            <span className="flex items-center gap-2">
                              {FULL_FORM_PATHS[t.type] ? <Link href={`${FULL_FORM_PATHS[t.type]}?txnId=${t.id}`} className={`font-medium ${LINK} hover:underline`}>View/Edit</Link> : <span className="text-[var(--color-text-disabled)]">--</span>}
                              {statusOf(t)?.paid ? <button type="button" onClick={() => void printTransaction(t)} className={`border-l border-[var(--color-divider-tertiary)] pl-2 font-medium ${LINK} hover:underline`}>Print</button> : null}
                              <DropdownMenu
                                trigger={(props) => (<button type="button" {...props} aria-label="More actions" className={LINK}><ChevronDown className="h-4 w-4" aria-hidden="true" /></button>)}
                                items={rowMenuItems(t)}
                              />
                            </span>
                          </td>
                        </tr>
                      ))}
                      {shown.length === 0 ? <tr><td colSpan={9} className="px-3 py-6 text-center text-sm">No transactions yet</td></tr> : null}
                      <tr className="font-semibold text-[var(--color-text-global)]"><td /><td className="px-3 py-3" /><td className="px-3 py-3">Total</td><td colSpan={3} /><td className="px-3 py-3 text-right">{money(total)}</td><td colSpan={2} /></tr>
                    </tbody>
                  </table>
                  <div className="mt-6 flex items-center justify-center gap-6 text-sm">
                    <button type="button" disabled={currentPage <= 1} onClick={() => setPage(1)} className="disabled:text-[var(--color-text-disabled)]">First</button>
                    <button type="button" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="disabled:text-[var(--color-text-disabled)]">Previous</button>
                    <span className="font-semibold text-[var(--color-text-global)]">{shown.length === 0 ? "0 of 0" : `${pageStart}–${pageEnd} of ${shown.length}`}</span>
                    <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="disabled:text-[var(--color-text-disabled)]">Next</button>
                    <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(totalPages)} className="disabled:text-[var(--color-text-disabled)]">Last</button>
                  </div>
                </div>
              ) : tab === "Activity Feed" ? (
                <div className="mt-8 rounded-lg bg-[var(--color-action-passive-subtle-hover)] p-8">
                  <h2 className="text-4xl text-[var(--color-text-global)]">Keep track of every interaction</h2>
                  <p className="mt-3 max-w-[760px] text-lg">Strengthen your connection with {customer.name}. Add a note, task, feedback survey, or contract – new activities will appear here from now on.</p>
                  <div className="mt-6 grid max-w-[920px] grid-cols-2 gap-4">
                    {([
                      { icon: FilePlus2, title: "Create a note", body: "Capture important details. Add your first note to keep customer info handy.", action: "Add note", onClick: () => setTab("Notes") },
                      { icon: ClipboardList, title: "Assign a task", body: "Stay organized. Create a task to track your work and never miss a step.", action: "Add task", onClick: () => { setTab("Tasks"); setTaskOpen(true); } },
                      { icon: MessageSquareHeart, title: "Add feedback survey", body: "Manage customer relationships in one place–respond to feedback or add new referral customers.", action: "Add feedback survey", onClick: () => setRecordKind("feedback") },
                      { icon: FileText, title: "Create a contract", body: "Speed up your sales. Add invoices, estimates, or contracts to keep deals moving.", action: "Add contract", onClick: () => setRecordKind("contract") }
                    ] as const).map((card) => (
                      <div key={card.title} className="flex min-h-[200px] flex-col rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5">
                        <card.icon className="h-6 w-6 text-[var(--color-text-global)]" aria-hidden="true" />
                        <p className="mt-4 text-xl text-[var(--color-text-global)]">{card.title}</p>
                        <p className="mt-1 text-base">{card.body}</p>
                        <div className="mt-auto flex justify-end border-t border-[var(--color-divider-tertiary)] pt-3">
                          <button type="button" onClick={card.onClick} className="rounded-md border border-[var(--color-qbo-green-border)] px-4 py-1.5 text-base text-[var(--color-qbo-green-text)]">{card.action}</button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <CustomerRecordList
                    records={records.filter((r) => r.customerId === customer.id)}
                    onStatus={(id, status) => setRecords((current) => current.map((r) => (r.id === id ? { ...r, status } : r)))}
                    onRemove={(id) => setRecords((current) => current.filter((r) => r.id !== id))}
                  />
                </div>
              ) : tab === "Statements" ? (
                customer ? <CustomerStatementsPanel customerId={customer.id} customerName={customer.name} customerEmail={customer.email} invoices={invoices.filter((i) => i.customerId === customer.id)} txns={txns} createOpen={statementOpen} onCreateOpen={() => setStatementOpen(true)} onCreateClose={() => setStatementOpen(false)} /> : null
              ) : tab === "Recurring Transactions" ? (
                <div className="mt-4">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <div className="w-[300px]"><InputField label="Search by template name" aria-label="Search by template name" value={recurringSearch} onChange={(e) => setRecurringSearch(e.target.value)} /></div>
                    <Link href="/all-apps/recurring-transactions" className={`${LINK} hover:underline`}>Manage recurring transactions</Link>
                  </div>
                  <table className="w-full border-collapse text-sm">
                    <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)]">{["Name", "Type", "Txn type", "Interval", "Previous date", "Next date", "Amount", "Action"].map((h) => <th key={h} className={`${TH} uppercase`}>{h}</th>)}</tr></thead>
                    <tbody>
                      {(() => {
                        const mineRecurring = recurring.filter((t) => customer && (t.payload.payee ?? "").trim().toLowerCase() === customer.name.trim().toLowerCase() && t.name.toLowerCase().includes(recurringSearch.trim().toLowerCase()));
                        if (mineRecurring.length === 0) return <tr><td colSpan={8} className="px-3 py-10 text-center text-base">No matching recurring transactions found.</td></tr>;
                        return mineRecurring.map((t) => (
                          <tr key={t.id} className="border-b border-[var(--color-divider-tertiary)]">
                            <td className="px-3 py-3">{t.name}</td>
                            <td className="px-3 py-3">{RECURRING_MODE_LABEL[t.mode]}</td>
                            <td className="px-3 py-3">{RECURRING_KIND_LABEL[t.kind]}</td>
                            <td className="px-3 py-3">{describeSchedule(t.schedule) || "--"}</td>
                            <td className="whitespace-nowrap px-3 py-3">{t.lastRun ? formatUsDate(t.lastRun) : "--"}</td>
                            <td className="whitespace-nowrap px-3 py-3">{t.nextDate ? formatUsDate(t.nextDate) : "--"}</td>
                            <td className="px-3 py-3">{money(t.payload.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0))}</td>
                            <td className="px-3 py-3"><Link href="/all-apps/recurring-transactions" className={`font-medium ${LINK} hover:underline`}>Manage</Link></td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              ) : tab === "Customer Details" ? (
                <div className="mt-4">
                  <div className="mb-2 flex justify-end"><Button variant="secondary" onClick={openEdit}>Edit</Button></div>
                  <div className="grid grid-cols-2 gap-10">
                    <div>
                      <p className="mb-2 text-base text-[var(--color-text-global)]">Contact info</p>
                      <dl className="border-t border-[var(--color-divider-tertiary)] text-base">
                        {([["Customer", customer.name], ["Email", dash(customer.email)], ["Cc", dash(customer.cc)], ["Bcc", dash(customer.bcc)], ["Phone", dash(customer.phone)], ["Mobile", dash(customer.mobile)], ["Fax", dash(customer.fax)], ["Other", dash(customer.other)], ["Website", dash(customer.website)], ["Notes", dash(customer.notes)]] as const).map(([k, v]) => (
                          <div key={k} className="grid grid-cols-[160px_1fr] border-b border-[var(--color-divider-tertiary)] px-3 py-3"><dt>{k}</dt><dd className="text-[var(--color-text-global)]">{v}</dd></div>
                        ))}
                      </dl>
                    </div>
                    <div>
                      <p className="mb-2 text-base text-[var(--color-text-global)]">Additional info</p>
                      <dl className="border-t border-[var(--color-divider-tertiary)] text-base">
                        {([["Billing address", dash(customer.address)], ["Shipping address", dash(customer.shippingAddress)], ["Terms", dash(BILL_TERMS.find((t) => t.value === customer.terms)?.label)], ["Payment method", dash(customer.paymentMethod)], ["Delivery method", DELIVERY_LABEL[customer.deliveryOption ?? ""] ?? "None"], ["Customer language", dash(customer.language)], ["Tax exemption details", dash(customer.taxExemptionDetails)], ["Company", dash(customer.companyName)], ["Parent customer", dash(parentName)]] as const).map(([k, v]) => (
                          <div key={k} className="grid grid-cols-[160px_1fr] border-b border-[var(--color-divider-tertiary)] px-3 py-3"><dt>{k}</dt><dd className="text-[var(--color-text-global)]">{v}</dd></div>
                        ))}
                      </dl>
                    </div>
                  </div>
                  <p className="mb-2 mt-8 text-base text-[var(--color-text-global)]">Attachments</p>
                  <ContactAttachments customerId={customer.id} />
                </div>
              ) : tab === "Late Fees" ? (
                <p className="mt-4 text-base">To apply late fees, you&apos;ll first need to turn them on at a company level under <strong className="text-[var(--color-text-global)]">Account and Settings</strong></p>
              ) : tab === "Notes" ? (
                <ContactNotes notes={contactNotes.notes} author={noteAuthor} onChange={(list) => void contactNotes.save(list)} onReload={() => void contactNotes.reload()} />
              ) : (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-end gap-3">
                    <Filter className="h-5 w-5 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                    <Button variant="primary" onClick={() => setTaskOpen(true)}>+ Add task</Button>
                  </div>
                  <table className="w-full border-collapse text-sm">
                    <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)]">{["Task", "Priority", "Assigned To", "Due Date ↑", "Actions"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                    <tbody>
                      {[...tasks].sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999")).map((task) => (
                        <tr key={task.id} className="border-b border-[var(--color-divider-tertiary)]">
                          <td className="px-3 py-3 text-[var(--color-text-global)]">{task.title}</td>
                          <td className="px-3 py-3">{task.priority}</td>
                          <td className="px-3 py-3">{task.assignedTo}</td>
                          <td className="px-3 py-3">{task.dueDate ? formatUsDate(task.dueDate) : "-"}</td>
                          <td className="px-3 py-3"><button type="button" onClick={() => void contactTasks.complete(task.id)} className={`${LINK} hover:underline`}>Mark done</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {tasks.length === 0 ? (
                    <div className="py-8 text-center">
                      <span className="mx-auto mb-2 flex h-6 w-6 items-center justify-center rounded-full bg-green-700 text-xs text-white">✓</span>
                      <p className="text-xl font-bold text-[var(--color-text-global)]">You&apos;re caught up!</p>
                      <p className="text-base">You don&apos;t have any tasks to do. Check back soon to stay on top of things.</p>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {editing && customer ? (
        <CustomerEditDrawer
          customer={customer}
          openingBalanceLocked={openingBalanceLocked(customer, mine.length > 0 || invoices.some((i) => i.customerId === customer.id))}
          initialSection={editSection}
          customers={customers.items}
          onSave={async (body) => {
            if (Object.keys(body).length > 0) await customers.update(customer.id, body as UpdateCustomerInput);
            setEditing(false);
            void customFields.reload();
            toast({ variant: "success", title: "Customer updated" });
          }}
          onClose={() => { setEditing(false); void customFields.reload(); }}
        />
      ) : null}
      {mergeOpen && customer ? (
        <MergeVendorsModal
          noun="customer"
          vendors={customers.items}
          fromVendorId={customer.id}
          onClose={() => setMergeOpen(false)}
          onMerge={async (fromId, intoId) => {
            const result = await customers.merge(fromId, intoId);
            const into = customers.items.find((c) => c.id === intoId);
            const { transactions, invoices, estimates, receipts } = result.moved;
            const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
            toast({
              variant: "success",
              title: "Contacts merged",
              description: `Moved ${count(transactions, "transaction", "transactions")}, ${count(invoices, "invoice", "invoices")}, ${count(estimates, "estimate", "estimates")} and ${count(receipts, "receipt", "receipts")} to ${into?.name ?? "the other customer"}.`
            });
            setMergeOpen(false);
            router.push(`/customerdetail?nameId=${encodeURIComponent(intoId)}`);
            return result;
          }}
        />
      ) : null}
      {recordKind && customer ? <CustomerRecordModal kind={recordKind} customerId={customer.id} onClose={() => setRecordKind(null)} onSave={(record) => { setRecords((current) => [...current, record]); setRecordKind(null); }} /> : null}
      {taskOpen ? (
        <TaskModal
          assignedTo={noteAuthor}
          onClose={() => setTaskOpen(false)}
          onSave={(task) => {
            void contactTasks.add(task);
            setTaskOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function TaskModal({ assignedTo, onClose, onSave }: { assignedTo: string; onClose: () => void; onSave: (task: ContactTask) => void }) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<ContactTask["priority"]>("Medium");
  const [dueDate, setDueDate] = useState("");
  return (
    <Modal open onClose={onClose} title="Add task" size="sm">
      <div className="flex flex-col gap-4">
        <InputField label="Task" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <Select label="Priority" value={priority} onChange={(v) => setPriority(v as ContactTask["priority"])} options={["Low", "Medium", "High"].map((p) => ({ value: p, label: p }))} placeholder="Medium" allowCustomValue={false} />
        <InputField label="Due date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        <p className="text-sm">Assigned to {assignedTo}</p>
      </div>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={title.trim() === ""} onClick={() => onSave({ id: crypto.randomUUID(), title: title.trim(), priority, assignedTo, dueDate, createdAt: new Date().toISOString() })}>Save</Button>
      </div>
    </Modal>
  );
}
