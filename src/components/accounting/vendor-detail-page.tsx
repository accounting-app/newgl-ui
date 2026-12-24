"use client";

import { FeedbackButton } from "@/components/layout/support-buttons";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, MessageSquareText, PanelLeftClose, PanelLeftOpen, Plus, Printer, RefreshCw, Search, Settings, Share, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { QBO_OUTLINE_BUTTON, QBO_OUTLINE_SPLIT_MAIN_BUTTON, QBO_OUTLINE_SPLIT_TOGGLE_BUTTON } from "@/components/ui/qbo-button-styles";
import { useCompany } from "@/lib/company/company-provider";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { confirmMakeInactive } from "@/lib/vendors/make-inactive";
import { clearVendorBalance } from "@/lib/vendors/inactive-adjustment";
import { copiedContactFrom, stashCopiedContact } from "@/lib/contacts/copy-contact";
import { ContactNotes } from "@/components/accounting/contact-notes";
import { createClient } from "@/lib/supabase/client";
import { MergeVendorsModal } from "@/components/accounting/merge-vendors-modal";
import { ContactAttachments } from "@/components/accounting/contact-attachments";
import { VendorEditDrawer, type VendorEditSection } from "@/components/accounting/vendor-edit-drawer";
import { openingBalanceLocked } from "@/lib/contacts/opening-balance-lock";
import { maskedAccount } from "@/lib/contacts/ach-info";
import { BILL_TERMS } from "@/lib/accounting/bill-terms";
import { recategorizeBody, singleCategoryLine } from "@/lib/accounting/recategorize";
import { FULL_FORM_PATHS, copyFormHref } from "@/lib/accounting/full-form-paths";
import { loadExtras, saveExtras, type ContactExtras } from "@/lib/contacts/contact-extras";
import { useContactNotes, useCustomFields } from "@/lib/hooks/use-contact-records";
import { balanceFor } from "@/lib/accounting/vendor-balance";
import { useBills } from "@/lib/hooks/use-bills";
import { usePayableBalances } from "@/lib/hooks/use-payable-balances";
import { useVendors } from "@/lib/hooks/use-vendors";
import type { CreateVendorInput, UpdateVendorInput } from "@/lib/services/vendors-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import type { Account, Transaction } from "@/modules/accounting/domain/models";
import { useUrlState } from "@/lib/url-state";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const titleCase = (id: string) => id.toLowerCase().split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const AMOUNT = (t: Transaction) => t.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0);
// A bill payment is money paid against a bill, so it is listed as a negative (like QuickBooks).
const SIGNED = (t: Transaction) => (t.type === "BILL_PAYMENT" || t.type === "VENDOR_CREDIT" || t.type === "CREDIT_CARD_CREDIT" ? -AMOUNT(t) : AMOUNT(t));
const LINK = "text-[var(--color-link-action)]";
const PAGE_SIZE = 50;
const TH = "px-3 py-3 text-left text-[13px] font-semibold uppercase text-[var(--color-text-global)]";
const DATE_RANGES = [
  { value: "", label: "All" },
  { value: "12m", label: "Last 12 months" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "lastmonth", label: "Last month" },
  { value: "year", label: "This year" }
];
function inRange(iso: string, range: string): boolean {
  if (!range) return true;
  const now = new Date();
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (range === "12m") return d >= new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()) && d <= now;
  if (range === "30d") return d >= new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30) && d <= now;
  if (range === "month") return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (range === "lastmonth") {
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return d.getFullYear() === last.getFullYear() && d.getMonth() === last.getMonth();
  }
  return d.getFullYear() === now.getFullYear();
}

type SortKey = "name" | "balance";
const SORT_LABELS: Record<SortKey, string> = { name: "Sort by name", balance: "Sort by open balance" };
const VENDOR_TABS = ["Transaction List", "Vendor Details", "Notes"] as const;

// QBO's vendor detail screen (/vendordetail?nameId=...): the vendor directory
// on the left; on the right the vendor's card, open balance summary, their
// transactions, their details and notes.
export function VendorDetailPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const nameId = searchParams.get("nameId") ?? "";
  const services = useMemo(() => getServiceContainer(), []);
  const vendors = useVendors();
  const { items: bills } = useBills();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const vendor = vendors.items.find((v) => v.id === nameId);

  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sortMenuOpen) return;
    function handleMouseDown(event: MouseEvent) {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) setSortMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSortMenuOpen(false);
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sortMenuOpen]);
  // Picking the sort that is already on flips its direction; picking the other one starts ascending.
  function chooseSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
    setSortMenuOpen(false);
  }
  const [tab, setTab] = useUrlState<(typeof VENDOR_TABS)[number]>("tab", "Transaction List", ["Transaction List", "Vendor Details", "Notes"]);
  const [type, setType] = useUrlState("type", "");
  const [status, setStatus] = useUrlState("status", "");
  const [dateRange, setDateRange] = useUrlState("date", "12m");
  // RIGHTTOOL #416 Vendor Detail Column Presets
  // The gear above the table: which optional columns to show (kept in this browser).
  const [hiddenCols, setHiddenCols] = useState<string[]>(() => { try { return JSON.parse(window.localStorage.getItem("newgl:vendor-txn-hidden-cols") ?? "[]") as string[]; } catch { return []; } });
  const [colsOpen, setColsOpen] = useState(false);
  const showMemo = !hiddenCols.includes("memo");
  const showStatus = !hiddenCols.includes("status");
  const toggleCol = (id: string, on: boolean) => setHiddenCols((cur) => { const next = on ? cur.filter((c) => c !== id) : [...cur, id]; window.localStorage.setItem("newgl:vendor-txn-hidden-cols", JSON.stringify(next)); return next; });
  const [extras, setExtras] = useState<ContactExtras>({});
  const customFields = useCustomFields("VENDOR");
  const contactNotes = useContactNotes("vendors", nameId);
  const [editing, setEditing] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [editSection, setEditSection] = useState<VendorEditSection | undefined>(undefined);
  // "Add payment info" on the Vendors list lands here with ?edit=ach and opens the panel at that section.
  useEffect(() => {
    const edit = searchParams.get("edit");
    if (edit === "ach") {
      setEditSection("ach");
      setEditing(true);
      window.history.replaceState(null, "", `/vendordetail?nameId=${encodeURIComponent(nameId)}`);
    }
  }, [searchParams, nameId]);
  // Notes are signed with the signed-in email, as QuickBooks signs them with the user's name.
  const [noteAuthor, setNoteAuthor] = useState("You");
  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (data.user?.email) setNoteAuthor(data.user.email);
    });
  }, []);
  const { activeCompany } = useCompany();
  const [directoryOpen, setDirectoryOpen] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    services.transactionService.listTransactions({}).then(setTxns).catch(() => setTxns([]));
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  useEffect(() => {
    if (nameId) setExtras(loadExtras(nameId));
  }, [nameId]);

  // Details saved in this browser before the server had fields for them are moved to the vendor, once.
  const migrated = useRef(new Set<string>());
  useEffect(() => {
    if (!vendor || migrated.current.has(vendor.id)) return;
    migrated.current.add(vendor.id);
    const local = loadExtras(vendor.id);
    const keys = ["title", "firstName", "middleName", "lastName", "suffix", "cc", "bcc", "mobile", "fax", "other", "website", "printName", "street1", "street2", "city", "state", "zip", "country", "notes", "accountNo", "terms", "achRouting"] as const;
    const patch: Record<string, string> = {};
    for (const key of keys) if (local[key] && !vendor[key]) patch[key] = local[key] as string;
    if (Object.keys(patch).length === 0) return;
    vendors
      .update(vendor.id, patch as UpdateVendorInput)
      .then(() => {
        const remaining: ContactExtras = { noteList: local.noteList };
        saveExtras(vendor.id, remaining);
        setExtras(remaining);
      })
      .catch(() => migrated.current.delete(vendor.id));
  }, [vendor, vendors]);

  const today = localTodayIso();
  const openBills = useMemo(() => bills.filter((b) => b.status === "OPEN"), [bills]);
  // What you owe each vendor comes from the ledger's Accounts Payable entries (like QuickBooks), so a
  // bill payment with no bill shows as a negative balance. Overdue still comes from the open bills.
  const { balances, entriesFor } = usePayableBalances();
  const [showCalc, setShowCalc] = useState(false);
  const balanceByVendor = useMemo(() => new Map(vendors.items.map((v) => [v.id, balanceFor(balances, v.name)])), [vendors.items, balances]);
  const openBalance = balanceByVendor.get(nameId) ?? 0;
  const calcEntries = vendor ? entriesFor(vendor.name) : [];
  const overdue = openBills.filter((b) => b.vendorId === nameId && b.dueDate < today).reduce((sum, b) => sum + b.openBalance, 0);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const active = vendors.items.filter((v) => v.status === "ACTIVE");
    const filtered = active.filter((v) => !q || v.name.toLowerCase().includes(q) || (v.email ?? "").toLowerCase().includes(q) || (v.phone ?? "").toLowerCase().includes(q) || (v.companyName ?? "").toLowerCase().includes(q));
    const sign = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) =>
      sortKey === "name" ? sign * a.name.localeCompare(b.name) : sign * ((balanceByVendor.get(a.id) ?? 0) - (balanceByVendor.get(b.id) ?? 0)) || a.name.localeCompare(b.name)
    );
  }, [vendors.items, search, sortKey, sortDir, balanceByVendor]);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const expenseAccountOptions = useMemo(() => accounts.filter((a) => a.category === "EXPENSE" || a.category === "OTHER_EXPENSE").map((a) => ({ value: a.id, label: a.name })), [accounts]);
  // A one-line expense or check can be moved to another expense account right in the list.
  async function changeCategory(t: Transaction, accountId: string) {
    const body = recategorizeBody(t, accountById, accountId);
    if (!body) return;
    try {
      const saved = await services.transactionService.updateTransaction(t.id, body);
      setTxns((current) => current.map((x) => (x.id === t.id ? saved : x)));
      toast({ variant: "success", title: "Category changed" });
    } catch (err) {
      toast({ variant: "error", title: "Could not change the category", description: err instanceof Error ? err.message : undefined });
    }
  }
  function categoryOf(t: Transaction): string {
    const expense = t.postings.find((p) => accountById.get(p.accountId)?.category === "EXPENSE" || accountById.get(p.accountId)?.category === "OTHER_EXPENSE");
    const line = expense ?? t.postings.find((p) => p.type === "DEBIT" && p.accountId !== t.sourceAccountId);
    return line ? accountById.get(line.accountId)?.name ?? "" : "";
  }

  const mine = useMemo(() => (vendor ? txns.filter((t) => t.payee === vendor.name).sort((a, b) => b.transactionDate.localeCompare(a.transactionDate)) : []), [txns, vendor]);
  const typeOptions = useMemo(() => [{ value: "", label: "All transactions" }, ...[...new Set(mine.map((t) => t.type))].map((t) => ({ value: t, label: titleCase(t) }))], [mine]);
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

  function listData(): ListData {
    return {
      title: `${vendor?.name ?? "Vendor"} transactions`,
      columns: ["Date", "Type", "No.", "Payee", "Category", "Memo", "Total", "Status"],
      rows: outputRows.map((t) => [formatUsDate(t.transactionDate), titleCase(t.type), t.referenceNumber ?? "", t.payee ?? "", categoryOf(t), t.memo ?? "", money(SIGNED(t)), t.status === "VOIDED" ? "Voided" : ""])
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
  // Errors are thrown so the panel can show them; the panel closes only when this succeeds.
  async function saveVendor(body: CreateVendorInput | UpdateVendorInput) {
    if (!vendor) return;
    if (Object.keys(body).length > 0) await vendors.update(vendor.id, body as UpdateVendorInput);
    setEditing(false);
    void customFields.reload();
    toast({ variant: "success", title: "Vendor updated" });
  }
  async function makeInactive() {
    if (!vendor) return;
    if (!(await confirmMakeInactive(openBalance !== 0 ? [vendor.name] : []))) return;
    try {
      // Clear the open balance with an adjusting journal entry first, so a failure leaves the vendor as it was.
      if (openBalance !== 0) {
        const problem = await clearVendorBalance(services, accounts, vendor.name, openBalance, localTodayIso(), openBills.filter((b) => b.vendorId === vendor.id));
        if (problem) return toast({ variant: "error", title: "Could not make inactive", description: problem });
      }
      await vendors.update(vendor.id, { status: "ARCHIVED" });
      toast({ variant: "success", title: "Vendor made inactive", description: openBalance !== 0 ? "An adjusting journal entry cleared the balance." : undefined });
      router.push("/all-apps/expenses-bills/vendors");
    } catch (err) {
      toast({ variant: "error", title: "Could not make inactive", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (!vendors.hydrated) return <p className="text-sm">Loading…</p>;

  const dash = (value?: string) => (value && value.trim() !== "" ? value : "-");
  const termsLabel = BILL_TERMS.find((t) => t.value === vendor?.terms)?.label;

  return (
    <div className="text-[var(--color-text-primary)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/all-apps/expenses-bills/vendors" className={`flex items-center gap-1 text-lg ${LINK}`}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          Vendors
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!vendor}
            title="Opens the New customer form filled with this vendor's info"
            onClick={() => {
              if (!vendor) return;
              stashCopiedContact(copiedContactFrom(vendor));
              router.push("/all-apps/customer-hub/customers?new=1&copy=1");
            }}
            className={`${QBO_OUTLINE_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Copy Info To Customer
          </button>
          <button
            type="button"
            disabled={!vendor}
            onClick={() => vendor && router.push(`/report/builder?rptId=${crypto.randomUUID()}&type=temp&token=PANDL&title=${encodeURIComponent(`Profit And Loss ${vendor.name}`)}&nameId=${encodeURIComponent(vendor.id)}&kind=vendor`)}
            className={`${QBO_OUTLINE_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Vendor P&amp;L
          </button>
          <FeedbackButton className="flex items-center gap-2 text-base text-[var(--color-text-global)] hover:underline">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            Give feedback
          </FeedbackButton>
          <div className="inline-flex">
            <button type="button" onClick={() => { setEditSection(undefined); setEditing(true); }} disabled={!vendor} className={`${QBO_OUTLINE_SPLIT_MAIN_BUTTON} disabled:opacity-50`}>Edit</button>
            <DropdownMenu
              trigger={(props) => (
                <button type="button" {...props} disabled={!vendor} aria-label="Edit menu" title="Edit menu" className={`${QBO_OUTLINE_SPLIT_TOGGLE_BUTTON} disabled:opacity-50`}>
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
              <button type="button" {...props} disabled={!vendor} className="inline-flex h-[37px] items-center gap-2 rounded-md bg-[var(--color-qbo-green)] px-4 text-base font-medium text-white hover:bg-[var(--color-qbo-green-hover)] disabled:opacity-50">
                New transaction <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            items={[
              { label: "Bill", onSelect: () => router.push(`/all-apps/expenses-bills/bills?new=1&vendor=${encodeURIComponent(nameId)}`) },
              { label: "Expense", onSelect: () => router.push("/expense?rt=close") },
              { label: "Check", onSelect: () => router.push("/check?rt=close") },
              { label: "Vendor Credit", onSelect: () => router.push(`/vendorcredit?payee=${encodeURIComponent(vendor?.name ?? "")}`) },
              { label: "Pay down credit card", onSelect: () => router.push("/paydowncard") }
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        {directoryOpen ? (
        <aside className="sticky top-2 flex h-[calc(100vh-150px)] min-h-[420px] w-[310px] shrink-0 flex-col rounded-lg border border-[var(--color-container-border-secondary)] bg-[var(--color-container-background-primary)] p-3">
          <div className="mb-1 flex items-center justify-end gap-1">
            <button type="button" aria-label="Hide the vendor list" title="Hide the vendor list" onClick={() => setDirectoryOpen(false)} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]"><PanelLeftClose className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="New vendor" title="New vendor" onClick={() => router.push("/all-apps/expenses-bills/vendors?new=1")} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]"><Plus className="h-5 w-5" aria-hidden="true" /></button>
          </div>
          <p className="mb-2 text-sm">Filter by name or details</p>
          <label className="flex items-center gap-2 rounded-md border border-[var(--color-input-border-primary)] px-3 py-2">
            <Search className="h-5 w-5 text-[var(--color-icon-secondary)]" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Search" className="w-full bg-transparent text-base outline-none" />
          </label>
          <div className="relative mt-3" ref={sortMenuRef}>
            <button
              type="button"
              onClick={() => setSortMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={sortMenuOpen}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[var(--color-qbo-green-border)] bg-[var(--color-container-background-primary)] px-3 py-2 text-base font-medium text-[var(--color-qbo-green-text)] hover:bg-[var(--color-action-passive-subtle-hover)]"
            >
              {SORT_LABELS[sortKey]}
              <span aria-hidden="true" className="text-[10px] leading-none">{sortDir === "asc" ? "▲" : "▼"}</span>
            </button>
            {sortMenuOpen ? (
              <div role="menu" className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="menuitem"
                    onClick={() => chooseSort(key)}
                    className="block w-full px-4 py-3 text-left text-base text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                  >
                    {SORT_LABELS[key]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <ul className="mt-3 min-h-0 flex-1 overflow-y-auto">
            {list.map((v) => (
              <li key={v.id}>
                <Link href={`/vendordetail?nameId=${encodeURIComponent(v.id)}`} className={`block px-4 py-3 text-base ${v.id === nameId ? "bg-[var(--color-action-passive-subtle-hover)]" : "hover:bg-[var(--color-action-passive-subtle-hover)]"}`}>
                  <span className="block font-medium text-[var(--color-text-global)]">{v.name}</span>
                  <span className="block text-sm">{money(balanceByVendor.get(v.id) ?? 0)}</span>
                </Link>
              </li>
            ))}
            {list.length === 0 ? <li className="px-4 py-3 text-sm">No matches</li> : null}
          </ul>
        </aside>
        ) : (
          <button type="button" aria-label="Show the vendor list" title="Show the vendor list" onClick={() => setDirectoryOpen(true)} className="rounded-md border border-[var(--color-divider-tertiary)] p-2 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]"><PanelLeftOpen className="h-5 w-5" aria-hidden="true" /></button>
        )}

        <div className="min-w-[520px] flex-1">
          {!vendor ? (
            <p className="rounded-lg bg-[var(--color-container-background-primary)] p-6 text-base">This vendor couldn&apos;t be found. Pick one from the list.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-stretch gap-4">
                <section className="min-w-[420px] flex-1 rounded-lg border border-[var(--color-container-border-secondary)] bg-[var(--color-container-background-primary)] p-6">
                  <div className="flex items-start justify-between">
                    <h1 className="text-3xl text-[var(--color-text-global)]">{vendor.name}</h1>
                    <p className="text-sm"><span className="font-semibold text-[var(--color-text-global)]">Currency Type:</span> USD</p>
                  </div>
                  <dl className="mt-5 grid grid-cols-3 gap-x-8 gap-y-5 text-sm">
                    <div><dt>Company</dt><dd className="text-base text-[var(--color-text-global)]">{vendor.companyName ?? "-"}</dd></div>
                    <div><dt>Billing address</dt><dd className="text-base text-[var(--color-text-global)]">{vendor.address ?? "-"}</dd></div>
                    <div><dt>Bill Pay ACH info</dt><dd className="text-base text-[var(--color-text-global)]">{vendor.achAccountLast4 ? maskedAccount(vendor.achAccountLast4) : "-"}</dd></div>
                    <div><dt>Email</dt><dd className="text-base text-[var(--color-text-global)]">{vendor.email ?? "-"}</dd></div>
                    <div><dt>Phone</dt><dd className="text-base text-[var(--color-text-global)]">{vendor.phone ?? "-"}</dd></div>
                    <div>
                      <dt>Notes</dt>
                      <dd className="text-base text-[var(--color-text-global)]">{vendor.notes ?? <button type="button" onClick={() => { setEditSection(undefined); setEditing(true); }} className={LINK}>Add notes</button>}</dd>
                    </div>
                  </dl>
                </section>
                <section className="w-[250px] rounded-lg border border-[var(--color-container-border-secondary)] bg-[var(--color-container-background-primary)] p-5">
                  <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-[var(--color-text-global)]">Summary</p>
                  <div className="mb-4 border-l-4 border-amber-400 pl-3"><p className="text-2xl text-[var(--color-text-global)]">{money(openBalance)}</p><p className="text-base">Open balance</p></div>
                  <div className="border-l-4 border-red-600 pl-3"><p className="text-2xl text-[var(--color-text-global)]">{money(overdue)}</p><p className="text-base">Overdue payment</p></div>
                  <button type="button" onClick={() => setShowCalc((v) => !v)} aria-expanded={showCalc} className={`mt-4 text-sm ${LINK} hover:underline`}>
                    {showCalc ? "Hide how this is calculated" : "How is this calculated?"}
                  </button>
                  {showCalc ? (
                    <div className="mt-2 text-xs">
                      <p className="mb-2">Open balance is what is in Accounts Payable under this vendor: bills add to it, bill payments take away from it. Expenses and checks paid straight from a bank account don&apos;t change it.</p>
                      {calcEntries.length === 0 ? (
                        <p className="text-[var(--color-text-global)]">No bills or bill payments, so nothing is owed.</p>
                      ) : (
                        <ul>
                          {calcEntries.map((e) => (
                            <li key={e.id} className="flex justify-between gap-2 border-t border-[var(--color-divider-tertiary)] py-1">
                              <span>{formatUsDate(e.date)} {titleCase(e.type)}{e.ref ? ` ${e.ref}` : ""}</span>
                              <span className="text-[var(--color-text-global)]">{money(e.effect)}</span>
                            </li>
                          ))}
                          <li className="flex justify-between gap-2 border-t border-[var(--color-text-primary)] py-1 font-semibold text-[var(--color-text-global)]"><span>Open balance</span><span>{money(openBalance)}</span></li>
                        </ul>
                      )}
                    </div>
                  ) : null}
                </section>
              </div>

              <nav className="mt-6 flex flex-wrap gap-8 border-b border-[var(--color-divider-tertiary)]" aria-label="Vendor sections">
                {VENDOR_TABS.map((t) => (
                  <button key={t} type="button" onClick={() => setTab(t)} className={`-mb-px border-b-2 px-1 pb-3 text-lg ${tab === t ? "border-[var(--color-qbo-green)] text-[var(--color-text-global)]" : "border-transparent"}`}>{t}</button>
                ))}
              </nav>

              {tab === "Transaction List" ? (
                <div className="mt-4">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-[230px]"><Select value={type} onChange={setType} options={typeOptions} placeholder="All transactions" allowCustomValue={false} showCheckmark /></div>
                      <div className="relative">
                        <button type="button" onClick={() => setFilterOpen((v) => !v)} aria-expanded={filterOpen} className="flex items-center gap-2 px-3 py-1.5 text-base text-[var(--color-text-global)] hover:underline">
                          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                          Filter{status ? " (1)" : ""}
                        </button>
                        {filterOpen ? (
                          <div className="absolute left-0 top-full z-20 mt-2 w-60 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                            <span className="mb-1 block text-sm">Status</span>
                            <Select value={status} onChange={setStatus} options={[{ value: "", label: "All" }, { value: "POSTED", label: "Posted" }, { value: "VOIDED", label: "Voided" }]} placeholder="All" allowCustomValue={false} optionSize="sm" />
                          </div>
                        ) : null}
                      </div>
                      <div className="w-[190px]" title="Dates"><Select value={dateRange} onChange={setDateRange} options={DATE_RANGES.map((o) => ({ ...o, label: `Dates: ${o.label}` }))} placeholder="Dates: All" allowCustomValue={false} optionSize="sm" /></div>
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton icon={Share} label="Export" size="lg" disabled={shown.length === 0} onClick={() => downloadCsv(listData(), `${vendor.name}-transactions`)} />
                      <IconButton icon={Printer} label="Print" size="lg" disabled={shown.length === 0} onClick={() => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.name))} />
                      <div className="relative">
                        <IconButton icon={Settings} label="Table settings" size="lg" onClick={() => setColsOpen((v) => !v)} />
                        {colsOpen ? (
                          <div className="absolute right-0 top-full z-20 mt-2 w-52 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                            <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Columns</p>
                            <div className="flex flex-col gap-2">
                              <Checkbox label="Memo" checked={showMemo} onChange={(e) => toggleCol("memo", e.target.checked)} />
                              <Checkbox label="Status" checked={showStatus} onChange={(e) => toggleCol("status", e.target.checked)} />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b-2 border-[var(--color-divider-tertiary)]">
                        <th className="w-10 px-3 py-3">
                          <input
                            type="checkbox"
                            className="qbo-checkbox"
                            aria-label="Select all transactions on this page"
                            disabled={pageRows.length === 0}
                            checked={pageRows.length > 0 && pageRows.every((t) => selected.has(t.id))}
                            onChange={(e) => setSelected(e.target.checked ? new Set(pageRows.map((t) => t.id)) : new Set())}
                          />
                        </th>
                        <th className={TH}>Date</th><th className={TH}>Type</th><th className={TH}>No.</th><th className={TH}>Payee</th><th className={TH}>Category</th>{showMemo ? <th className={TH}>Memo</th> : null}<th className={`${TH} text-right`}>Total</th>{showStatus ? <th className={TH}>Status</th> : null}<th className={TH}>Action</th>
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
                          <td className="px-3 py-3">
                            {singleCategoryLine(t, accountById) ? (
                              <select
                                aria-label={`Category for ${t.referenceNumber || t.type}`}
                                value={singleCategoryLine(t, accountById)!.accountId}
                                onChange={(e) => void changeCategory(t, e.target.value)}
                                className="max-w-[200px] rounded border border-[var(--color-input-border-primary)] bg-transparent px-1 py-1 text-sm"
                              >
                                {expenseAccountOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </select>
                            ) : categoryOf(t)}
                          </td>
                          {showMemo ? <td className="px-3 py-3">{t.memo ?? ""}</td> : null}
                          <td className="px-3 py-3 text-right">{money(SIGNED(t))}</td>
                          {showStatus ? <td className="px-3 py-3">{t.status === "VOIDED" ? "Voided" : ""}</td> : null}
                          <td className="whitespace-nowrap px-3 py-3 text-sm">
                            <span className="flex items-center gap-2">
                              {FULL_FORM_PATHS[t.type] ? <Link href={`${FULL_FORM_PATHS[t.type]}?txnId=${t.id}`} className={`font-medium ${LINK} hover:underline`}>View/Edit</Link> : <span className="text-[var(--color-text-disabled)]">--</span>}
                              <DropdownMenu
                                trigger={(props) => (
                                  <button type="button" {...props} aria-label="More actions" className={LINK}><ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
                                )}
                                items={[
                                  { label: "Copy", disabled: copyFormHref(t.type, t.id) === null, onSelect: () => { const href = copyFormHref(t.type, t.id); if (href) router.push(href); } },
                                  { label: "Delete", onSelect: () => void removeTransaction(t, "delete") },
                                  { label: "Void", disabled: t.status === "VOIDED", onSelect: () => void removeTransaction(t, "void") }
                                ]}
                              />
                            </span>
                          </td>
                        </tr>
                      ))}
                      {shown.length === 0 ? <tr><td colSpan={8 + (showMemo ? 1 : 0) + (showStatus ? 1 : 0)} className="px-3 py-6 text-center text-sm">No transactions yet</td></tr> : null}
                      <tr className="font-semibold text-[var(--color-text-global)]"><td /><td className="px-3 py-3" /><td className="px-3 py-3">Total</td><td colSpan={3 + (showMemo ? 1 : 0)} /><td className="px-3 py-3 text-right">{money(total)}</td><td colSpan={1 + (showStatus ? 1 : 0)} /></tr>
                    </tbody>
                  </table>
                  <div className="mt-6 flex items-center justify-center gap-6 text-sm">
                    <button type="button" disabled={currentPage <= 1} onClick={() => setPage(1)} className="disabled:text-[var(--color-text-disabled)]">First</button>
                    <button type="button" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="disabled:text-[var(--color-text-disabled)]">Previous</button>
                    <span className="font-semibold text-[var(--color-text-global)]">{shown.length === 0 ? "0 of 0" : `${pageStart} - ${pageEnd} of ${shown.length}`}</span>
                    <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="disabled:text-[var(--color-text-disabled)]">Next</button>
                    <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(totalPages)} className="disabled:text-[var(--color-text-disabled)]">Last</button>
                  </div>
                </div>
              ) : tab === "Vendor Details" ? (
                <div className="mt-4">
                  <div className="mb-2 flex justify-end"><Button variant="secondary" onClick={() => { setEditSection(undefined); setEditing(true); }}>Edit</Button></div>
                  <div className="grid grid-cols-2 gap-10">
                    <div>
                      <p className="mb-2 text-base text-[var(--color-text-global)]">Contact info</p>
                      <dl className="border-t border-[var(--color-divider-tertiary)] text-base">
                        {([["Vendor", vendor.name], ["Email", dash(vendor.email)], ["Cc", dash(vendor.cc)], ["Bcc", dash(vendor.bcc)], ["Phone", dash(vendor.phone)], ["Mobile", dash(vendor.mobile)], ["Fax", dash(vendor.fax)], ["Other", dash(vendor.other)], ["Website", dash(vendor.website)]] as const).map(([k, v]) => (
                          <div key={k} className="grid grid-cols-[160px_1fr] border-b border-[var(--color-divider-tertiary)] px-3 py-3"><dt>{k}</dt><dd className="text-[var(--color-text-global)]">{v}</dd></div>
                        ))}
                      </dl>
                    </div>
                    <div>
                      <p className="mb-2 text-base text-[var(--color-text-global)]">Additional info</p>
                      <dl className="border-t border-[var(--color-divider-tertiary)] text-base">
                        {([["Bill Pay ACH info", vendor.achAccountLast4 ? maskedAccount(vendor.achAccountLast4) : "-"], ["Billing address", dash(vendor.address)], ["Terms", termsLabel ?? "-"], ["Company", dash(vendor.companyName)], ["Notes", dash(vendor.notes)], ...customFields.fields.map((f) => [f.name, dash(vendor.customValues?.[f.id])] as const)] as ReadonlyArray<readonly [string, string]>).map(([k, v]) => (
                          <div key={k} className="grid grid-cols-[160px_1fr] border-b border-[var(--color-divider-tertiary)] px-3 py-3"><dt>{k}</dt><dd className="text-[var(--color-text-global)]">{v}</dd></div>
                        ))}
                      </dl>
                    </div>
                  </div>
                  <p className="mb-2 mt-8 text-base text-[var(--color-text-global)]">Attachments</p>
                  <ContactAttachments vendorId={vendor.id} />
                </div>
              ) : (
                <ContactNotes
                  notes={contactNotes.notes}
                  author={noteAuthor}
                  onChange={(list) => void contactNotes.save(list)}
                  onReload={() => void contactNotes.reload()}
                />
              )}
            </>
          )}
        </div>
      </div>

      {mergeOpen && vendor ? (
        <MergeVendorsModal
          vendors={vendors.items}
          fromVendorId={vendor.id}
          onClose={() => setMergeOpen(false)}
          onMerge={async (fromId, intoId) => {
            const result = await vendors.merge(fromId, intoId);
            const into = vendors.items.find((v) => v.id === intoId);
            const { transactions, bills, receipts } = result.moved;
            toast({
              variant: "success",
              title: "Contacts merged",
              description: `Moved ${transactions} ${transactions === 1 ? "transaction" : "transactions"}, ${bills} ${bills === 1 ? "bill" : "bills"} and ${receipts} ${receipts === 1 ? "receipt" : "receipts"} to ${into?.name ?? "the other vendor"}.`
            });
            setMergeOpen(false);
            router.push(`/vendordetail?nameId=${encodeURIComponent(intoId)}`);
            return result;
          }}
        />
      ) : null}
      {editing && vendor ? <VendorEditDrawer vendor={vendor} openingBalanceLocked={openingBalanceLocked(vendor, mine.length > 0 || bills.some((b) => b.vendorId === vendor.id))} expenseAccountOptions={expenseAccountOptions} initialSection={editSection} onSave={saveVendor} onClose={() => { setEditing(false); setEditSection(undefined); void customFields.reload(); }} /> : null}
    </div>
  );
}
