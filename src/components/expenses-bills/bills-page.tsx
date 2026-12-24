"use client";

import { listRecurring, type RecurringTemplate } from "@/lib/services/recurring-service";
import { paymentReferences } from "@/lib/accounting/document-lines";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { dueStatus } from "@/lib/accounting/due-status";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Filter, GripVertical, HelpCircle, Maximize, MessageSquarePlus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { periodRange, type SpendPeriod } from "@/lib/expenses/spend";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateField } from "@/components/ui/date-field";
import { IconButton } from "@/components/ui/icon-button";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useVendors } from "@/lib/hooks/use-vendors";
import { useBills } from "@/lib/hooks/use-bills";
import type { Bill, BillStatus } from "@/lib/services/bills-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";
import { BILL_COPY_KEY, type BillDraft, TransactionFormModal } from "@/components/expenses-bills/transaction-form-modal";
import { updateDocument } from "@/lib/services/documents-service";
import { PayBillsModal } from "@/components/expenses-bills/pay-bills-modal";
import { useUrlState, withParams } from "@/lib/url-state";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const STATUS_LABEL: Record<BillStatus, string> = { DRAFT: "For review", OPEN: "Unpaid", PAID: "Paid" };
const TABS: BillStatus[] = ["DRAFT", "OPEN", "PAID"];

type ColumnId = "vendor" | "dueDate" | "billAmount" | "openBalance" | "status" | "source" | "billNo" | "billDate" | "category" | "class" | "location" | "memo";
const COLUMN_LABELS: Record<ColumnId, string> = {
  vendor: "Vendor",
  dueDate: "Due Date",
  billAmount: "Bill Amount",
  openBalance: "Open Balance",
  status: "Status",
  source: "Source",
  billNo: "Bill No.",
  billDate: "Bill Date",
  category: "Category",
  class: "Class",
  location: "Location",
  memo: "Memo"
};
const DEFAULT_COLUMN_ORDER: ColumnId[] = ["vendor", "dueDate", "billAmount", "openBalance", "status", "source", "billNo", "billDate", "category", "class", "location", "memo"];
const DEFAULT_HIDDEN_COLUMNS: ColumnId[] = ["source", "billNo", "billDate", "category", "class", "location", "memo"];
const SORTABLE_COLUMNS: ColumnId[] = DEFAULT_COLUMN_ORDER.filter((id) => id !== "source");
const AMOUNT_COLUMNS: ColumnId[] = ["billAmount", "openBalance"];

type DatePreset = "all" | "custom" | Exclude<SpendPeriod, "last-30">;
const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  all: "All dates",
  "this-month": "This Month",
  "this-quarter": "This Quarter",
  "this-year": "This Year",
  "last-month": "Last Month",
  "last-quarter": "Last Quarter",
  "last-year": "Last Year",
  custom: "Custom"
};
const ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100];

type ListSettings = {
  columnOrder: ColumnId[];
  hiddenColumns: ColumnId[];
  sortKey: ColumnId;
  sortDir: "asc" | "desc";
  rowsPerPage: number;
  rowHeight: "comfortable" | "compact";
  alternateRowColor: boolean;
};
const DEFAULT_LIST_SETTINGS: ListSettings = {
  columnOrder: DEFAULT_COLUMN_ORDER,
  hiddenColumns: DEFAULT_HIDDEN_COLUMNS,
  sortKey: "dueDate",
  sortDir: "asc",
  rowsPerPage: 10,
  rowHeight: "comfortable",
  alternateRowColor: false
};

/** Settings saved before a column existed lack it: it is added, and hidden if it is one of the optional ones. */
function normalizeSettings(saved: ListSettings): ListSettings {
  const missing = DEFAULT_COLUMN_ORDER.filter((id) => !saved.columnOrder.includes(id));
  if (missing.length === 0) return saved;
  return { ...saved, columnOrder: [...saved.columnOrder, ...missing], hiddenColumns: [...saved.hiddenColumns, ...missing.filter((id) => DEFAULT_HIDDEN_COLUMNS.includes(id))] };
}

// Phase 1.5, Step 3: real persistence, and paying/entering a bill now
// posts a real beancount transaction (see @/lib/hooks/use-bills and
// newgl-specs/plans/qbo-free-features/QBO_FREE_FEATURES_PLAN.md).
// The email-in banner other Accounting screens show ("Anyone can autofill
// receipts... by sending files to <address>") is intentionally left off
// here too, same as Receipts -- there's no real inbound-email pipeline
// behind it yet.
export function BillsPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const { items: vendors, hydrated: vendorsHydrated } = useVendors();
  const { items: bills, hydrated, add, update, pay, remove } = useBills();

  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  const categoryOptions = useMemo(
    () => accounts.filter((a) => a.category === "EXPENSE" || a.category === "OTHER_EXPENSE").map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );
  const categoryNameById = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const vendorOptions = useMemo(() => vendors.filter((v) => v.status === "ACTIVE").map((v) => ({ value: v.id, label: v.name })), [vendors]);
  const vendorNameById = useMemo(() => new Map(vendors.map((v) => [v.id, v.name])), [vendors]);

  const [tab, setTab] = useUrlState<BillStatus>("tab", "DRAFT", ["DRAFT", "OPEN", "PAID"]);
  const tabCounts = useMemo(() => Object.fromEntries(TABS.map((s) => [s, bills.filter((b) => b.status === s).length])), [bills]);
  const openBills = useMemo(() => bills.filter((b) => b.status === "OPEN"), [bills]);

  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [vendorFilter, setVendorFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useUrlState("category", "");
  const [datePreset, setDatePreset] = useUrlState<DatePreset>("date", "this-year", ["all", "this-month", "this-quarter", "this-year", "last-month", "last-quarter", "last-year", "custom"]);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  // QuickBooks opens on the current year's bills; the chip under the filters clears it.
  const dateRange = useMemo(() => {
    if (datePreset === "all") return null;
    if (datePreset === "custom") return customFrom || customTo ? { from: customFrom || "0000-01-01", to: customTo || "9999-12-31" } : null;
    // The whole month, quarter or year, not just up to today: bills can be dated ahead.
    const range = periodRange(datePreset, localTodayIso());
    if (!datePreset.startsWith("this-")) return range;
    const [year, month] = range.from.split("-").map(Number);
    const span = datePreset === "this-year" ? 12 : datePreset === "this-quarter" ? 3 : 1;
    return { from: range.from, to: new Date(Date.UTC(year, month - 1 + span, 0)).toISOString().slice(0, 10) };
  }, [datePreset, customFrom, customTo]);
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const activeFilterCount = [categoryFilter, dueFrom, dueTo, minAmount, maxAmount].filter((v) => v !== "").length;
  function resetFilters() {
    setVendorFilter("");
    setCategoryFilter("");
    setDueFrom("");
    setDueTo("");
    setMinAmount("");
    setMaxAmount("");
  }
  useEffect(() => {
    if (!filterOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) setFilterOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [filterOpen]);

  // -- Edit form (real, existing capability) --
  const today = localTodayIso();
  const [showEditForm, setShowEditForm] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [categoryAccountId, setCategoryAccountId] = useState("");
  const [memo, setMemo] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  function resetEditForm() {
    setVendorId("");
    setBillNumber("");
    setBillDate(today);
    setDueDate(today);
    setAmount("");
    setCategoryAccountId("");
    setMemo("");
    setEditingId(null);
    setShowEditForm(false);
  }

  function startEdit(bill: Bill) {
    setEditingId(bill.id);
    setVendorId(bill.vendorId);
    setBillNumber(bill.billNumber ?? "");
    setBillDate(bill.billDate);
    setDueDate(bill.dueDate);
    setAmount(String(bill.amount));
    setCategoryAccountId(bill.categoryAccountId ?? "");
    setMemo(bill.memo ?? "");
    setShowEditForm(true);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!vendorId || !editingId || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    try {
      await update(editingId, {
        vendorId,
        billNumber: billNumber.trim() || undefined,
        billDate,
        dueDate,
        amount: parsedAmount,
        categoryAccountId: categoryAccountId || undefined,
        memo: memo.trim() || undefined
      });
      toast({ variant: "success", title: "Bill updated" });
      resetEditForm();
    } catch (err) {
      toast({ variant: "error", title: "Could not update this bill", description: err instanceof Error ? err.message : undefined });
    }
  }

  // -- Mark paid: needs a payment account, so it opens a small dialog
  // rather than flipping status directly -- paying a bill posts a real
  // Dr Accounts Payable / Cr Cash-or-Bank transaction now (Phase 1.5,
  // Step 3), which requires knowing which bank/credit account to credit.
  const [payingBill, setPayingBill] = useState<Bill | null>(null);

  async function handleConfirmPay(paymentAccountId: string, paymentDate: string) {
    if (!payingBill) return;
    try {
      await pay(payingBill.id, { paymentAccountId, paymentDate });
      toast({ variant: "success", title: "Bill marked paid" });
      setPayingBill(null);
    } catch (err) {
      toast({ variant: "error", title: "Could not mark this bill paid", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function handleDelete(bill: Bill) {
    try {
      await remove(bill.id);
      toast({ variant: "success", title: "Bill deleted" });
    } catch (err) {
      toast({ variant: "error", title: "Could not delete this bill", description: err instanceof Error ? err.message : undefined });
    }
  }

  // -- New bill (via the shared full-screen form, real save) + Pay bills --
  const [showNewBillModal, setShowNewBillModal] = useState(false);
  const [showPayBills, setShowPayBills] = useState(false);
  const [newBillVendorId, setNewBillVendorId] = useState("");
  // "Copy to Bill" from the expense form leaves its payee, memo and lines here (opened with ?copy=1).
  const [billDraft, setBillDraft] = useState<BillDraft | null>(null);
  // Use / Edit on a recurring bill opens this page with ?template=<id>.
  const [billTemplate, setBillTemplate] = useState<{ template: RecurringTemplate; edit: boolean } | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const templateId = params.get("template");
    if (!templateId) return;
    const edit = params.get("edit") === "1";
    window.history.replaceState(null, "", window.location.pathname);
    listRecurring()
      .then((all) => {
        const found = all.find((t) => t.id === templateId);
        if (!found) return toast({ variant: "error", title: "That recurring bill no longer exists" });
        setBillTemplate({ template: found, edit });
        setShowNewBillModal(true);
      })
      .catch(() => toast({ variant: "error", title: "Could not load that recurring bill" }));
  }, [toast]);
  const [copyPending, setCopyPending] = useState(false);
  // Links from the Expenses overview ("Create bill", "Pay bills") open the right window straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1" && params.get("copy") === "1") {
      try {
        const draft = JSON.parse(window.localStorage.getItem(BILL_COPY_KEY) ?? "null");
        window.localStorage.removeItem(BILL_COPY_KEY);
        if (draft) setBillDraft(draft);
      } catch {
        // storage unavailable: an empty bill
      }
      setCopyPending(true);
    } else if (params.get("new") === "1") {
      setNewBillVendorId(params.get("vendor") ?? "");
      setShowNewBillModal(true);
    }
    if (params.get("pay") === "1") setShowPayBills(true);
    // The overview's funnel cards open their own tab.
    const linkedTab = ({ "for-review": "DRAFT", unpaid: "OPEN", paid: "PAID" } as const)[params.get("tab") ?? ""];
    if (linkedTab) setTab(linkedTab);
    // Those one-off requests leave the address; the tab and filters stay in it, so it can be bookmarked.
    if (params.has("new") || params.has("pay")) {
      const rest = withParams(`${window.location.pathname}${window.location.search}`, ["new", "pay", "copy", "vendor"].map((name) => ({ name, value: null })));
      window.history.replaceState(null, "", rest);
    }
  }, []);
  // The copied bill opens once the vendors are loaded, so its vendor can be picked by name.
  useEffect(() => {
    if (!copyPending || !vendorsHydrated) return;
    setCopyPending(false);
    setNewBillVendorId(vendors.find((v) => v.name === billDraft?.payee)?.id ?? "");
    setShowNewBillModal(true);
  }, [copyPending, vendorsHydrated, vendors, billDraft]);
  // -- Customize (sort/rows/columns), persisted per company --
  const settingsKey = activeCompany ? companyScopedKey(activeCompany.name, "bills-list-settings") : "newgl:phase1:pending:bills-list-settings";
  const [savedSettings, setSavedSettings] = usePersistedJSON<ListSettings>(settingsKey, DEFAULT_LIST_SETTINGS);
  const listSettings = useMemo(() => normalizeSettings(savedSettings), [savedSettings]);
  const setListSettings = (update: (current: ListSettings) => ListSettings) => setSavedSettings((current) => update(normalizeSettings(current)));
  const [openSections, setOpenSections] = useState({ sort: false, rows: false, columns: true });
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const dragColumnRef = useRef<ColumnId | null>(null);

  function reorderColumn(targetId: ColumnId) {
    const draggedId = dragColumnRef.current;
    dragColumnRef.current = null;
    if (!draggedId || draggedId === targetId) return;
    setListSettings((current) => {
      const order = [...current.columnOrder];
      const from = order.indexOf(draggedId);
      const to = order.indexOf(targetId);
      if (from === -1 || to === -1) return current;
      order.splice(from, 1);
      order.splice(to, 0, draggedId);
      return { ...current, columnOrder: order };
    });
  }
  function toggleColumn(id: ColumnId, checked: boolean) {
    setListSettings((current) => ({ ...current, hiddenColumns: checked ? current.hiddenColumns.filter((c) => c !== id) : [...current.hiddenColumns, id] }));
  }

  function toggleFullScreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast({ variant: "error", title: "Full screen is not available here" }));
  }

  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [tab, vendorFilter, categoryFilter, dateRange, dueFrom, dueTo, minAmount, maxAmount, listSettings.rowsPerPage]);

  // Extra sort columns (Shift-click a header), applied after the main one.
  const [extraSorts, setExtraSorts] = useState<{ key: ColumnId; dir: "asc" | "desc" }[]>([]);
  function clickSort(id: ColumnId, additive: boolean) {
    if (!additive) {
      setExtraSorts([]);
      setListSettings((c) => ({ ...c, sortKey: id, sortDir: c.sortKey === id && c.sortDir === "asc" ? "desc" : "asc" }));
      return;
    }
    if (listSettings.sortKey === id) {
      setListSettings((c) => ({ ...c, sortDir: c.sortDir === "asc" ? "desc" : "asc" }));
      return;
    }
    setExtraSorts((current) => {
      const existing = current.find((s) => s.key === id);
      if (!existing) return [...current, { key: id, dir: "asc" }];
      if (existing.dir === "asc") return current.map((s) => (s.key === id ? { ...s, dir: "desc" } : s));
      return current.filter((s) => s.key !== id);
    });
  }

  const sortedFilteredBills = useMemo(() => {
    const min = minAmount.trim() === "" ? null : Number(minAmount);
    const max = maxAmount.trim() === "" ? null : Number(maxAmount);
    const filtered = bills.filter(
      (b) =>
        b.status === tab &&
        (vendorFilter === "" || b.vendorId === vendorFilter) &&
        (categoryFilter === "" || b.categoryAccountId === categoryFilter) &&
        (!dateRange || (b.billDate >= dateRange.from && b.billDate <= dateRange.to)) &&
        (dueFrom === "" || b.dueDate >= dueFrom) &&
        (dueTo === "" || b.dueDate <= dueTo) &&
        (min === null || !Number.isFinite(min) || b.amount >= min) &&
        (max === null || !Number.isFinite(max) || b.amount <= max)
    );
    const compare = (key: ColumnId, a: Bill, b: Bill): number => {
      if (key === "vendor") return (vendorNameById.get(a.vendorId) ?? "").localeCompare(vendorNameById.get(b.vendorId) ?? "");
      if (key === "billNo") return (a.billNumber ?? "").localeCompare(b.billNumber ?? "");
      if (key === "billDate") return a.billDate.localeCompare(b.billDate);
      if (key === "category") return (categoryNameById.get(a.categoryAccountId ?? "") ?? "").localeCompare(categoryNameById.get(b.categoryAccountId ?? "") ?? "");
      if (key === "dueDate") return a.dueDate.localeCompare(b.dueDate);
      if (key === "billAmount") return a.amount - b.amount;
      if (key === "openBalance") return a.openBalance - b.openBalance;
      if (key === "status") return columnValue("status", a).localeCompare(columnValue("status", b));
      if (key === "class") return (a.className ?? "").localeCompare(b.className ?? "");
      if (key === "location") return (a.location ?? "").localeCompare(b.location ?? "");
      if (key === "memo") return (a.memo ?? "").localeCompare(b.memo ?? "");
      return 0;
    };
    const order = [{ key: listSettings.sortKey, dir: listSettings.sortDir }, ...extraSorts];
    return [...filtered].sort((a, b) => {
      for (const { key, dir } of order) {
        const diff = compare(key, a, b);
        if (diff !== 0) return dir === "asc" ? diff : -diff;
      }
      return 0;
    });
  }, [bills, tab, vendorFilter, categoryFilter, dateRange, dueFrom, dueTo, minAmount, maxAmount, listSettings, extraSorts, vendorNameById, categoryNameById]);

  // -- Row selection and batch actions --
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set()), [tab, vendorFilter, categoryFilter, dateRange, dueFrom, dueTo, minAmount, maxAmount, page]);
  const lastRowRef = useRef<string | null>(null);
  // RIGHTTOOL #81 Shift-Click In All Lists
  // RightTool shift-click: Shift ticks everything from the last ticked row to this one.
  function toggleRow(id: string, shift = false) {
    const ids = pageRows.map((b) => b.id);
    const from = shift && lastRowRef.current ? ids.indexOf(lastRowRef.current) : -1;
    const to = ids.indexOf(id);
    lastRowRef.current = id;
    setSelected((current) => {
      const next = new Set(current);
      if (from >= 0 && to >= 0) {
        const want = !current.has(id);
        for (const k of ids.slice(Math.min(from, to), Math.max(from, to) + 1)) { if (want) next.add(k); else next.delete(k); }
        return next;
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const [payingSelected, setPayingSelected] = useState(false);
  async function deleteSelected() {
    const ids = [...selected];
    const yes = await requestConfirmation({
      warning: true,
      title: ids.length === 1 ? "Delete bill" : `Delete ${ids.length} bills`,
      message: `Are you sure you want to delete ${ids.length === 1 ? "this bill" : `these ${ids.length} bills`}?`,
      confirmLabel: "Yes",
      cancelLabel: "No"
    });
    if (!yes) return;
    let deleted = 0;
    for (const id of ids) {
      try {
        await remove(id);
        deleted += 1;
      } catch {
        // keep going; the toast below reports how many worked
      }
    }
    setSelected(new Set());
    toast(
      deleted === ids.length
        ? { variant: "success", title: deleted === 1 ? "Bill deleted" : `${deleted} bills deleted` }
        : { variant: "error", title: `Deleted ${deleted} of ${ids.length} bills`, description: "Some bills could not be deleted." }
    );
  }

  const total = useMemo(() => sortedFilteredBills.reduce((sum, b) => sum + b.amount, 0), [sortedFilteredBills]);
  const totalPages = Math.max(1, Math.ceil(sortedFilteredBills.length / listSettings.rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pageStart = sortedFilteredBills.length === 0 ? 0 : (currentPage - 1) * listSettings.rowsPerPage + 1;
  const pageEnd = Math.min(currentPage * listSettings.rowsPerPage, sortedFilteredBills.length);
  const pageRows = sortedFilteredBills.slice((currentPage - 1) * listSettings.rowsPerPage, currentPage * listSettings.rowsPerPage);

  const visibleColumns = listSettings.columnOrder.filter((id) => !listSettings.hiddenColumns.includes(id));
  const cellPadding = listSettings.rowHeight === "compact" ? "p-1" : "p-2";

  function columnValue(id: ColumnId, bill: Bill): string {
    switch (id) {
      case "source":
        return "Manual";
      case "vendor":
        return vendorNameById.get(bill.vendorId) ?? "Unknown vendor";
      case "billNo":
        return bill.billNumber || "--";
      case "billDate":
        return formatUsDate(bill.billDate);
      case "category":
        return bill.categoryAccountId ? categoryNameById.get(bill.categoryAccountId) ?? "--" : "--";
      case "dueDate":
        return formatUsDate(bill.dueDate);
      case "billAmount":
        return formatMoney(bill.amount);
      case "openBalance":
        return formatMoney(bill.openBalance);
      case "status":
        return bill.status === "OPEN" ? dueStatus(bill.dueDate, localTodayIso()).label : STATUS_LABEL[bill.status];
      case "class":
        return bill.className || "--";
      case "location":
        return bill.location || "--";
      case "memo":
        return bill.memo || "--";
    }
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <PageBreadcrumb section="Expenses &amp; Pay Bills" title="Bills" />
        <div className="flex items-center gap-4 text-sm text-[var(--color-text-primary)]">
          <FeedbackButton className="flex items-center gap-1.5 hover:text-[var(--color-text-global)]">
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            Give feedback
          </FeedbackButton>
          <IconButton icon={ExternalLink} label="Open in a new tab" size="sm" onClick={() => window.open(window.location.href, "_blank", "noopener")} />
          <IconButton icon={Maximize} label="Full screen" size="sm" onClick={toggleFullScreen} />
        </div>
      </div>
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Bills</h1>
        <div className="flex items-center gap-4">
          <button type="button" disabled title="Not available yet" className="cursor-not-allowed text-base font-medium text-[var(--color-text-disabled)]">
            Manage email settings
          </button>
          <Button variant="secondary" onClick={() => setShowPayBills(true)}>
            Pay bills
          </Button>
          <DropdownMenu
            items={[{ label: "Create bill", onSelect: () => setShowNewBillModal(true) }]}
            trigger={(props) => (
              <Button variant="primary" {...props}>
                Add bill
                <ChevronDown className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          />
        </div>
      </div>

      <div className="mb-6 flex gap-2 border-b border-[var(--color-divider-tertiary)]">
        {TABS.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setTab(status)}
            className={`-mb-px border-b-2 px-4 py-3 text-base transition-colors ${
              tab === status ? "border-[var(--color-ui-primary)] text-[var(--color-text-global)]" : "border-transparent text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
            }`}
          >
            {STATUS_LABEL[status]}
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-[240px]">
            <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Vendor</span>
            <Select value={vendorFilter} onChange={setVendorFilter} options={[{ value: "", label: "All" }, ...vendorOptions]} placeholder="All" allowCustomValue={false} />
          </div>
          <div>
            <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Bill Date</span>
            <div className="flex items-center gap-2">
              <DropdownMenu
                align="left"
                items={(Object.keys(DATE_PRESET_LABELS) as DatePreset[]).map((preset) => ({ label: DATE_PRESET_LABELS[preset], onSelect: () => setDatePreset(preset) }))}
                trigger={(props) => (
                  <button type="button" {...props} className="flex h-10 w-[240px] items-center justify-between rounded border border-[var(--color-button-border)] px-3 text-base text-[var(--color-text-global)]">
                    {DATE_PRESET_LABELS[datePreset]}
                    <Calendar className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                  </button>
                )}
              />
              {datePreset === "custom" ? (
                <>
                  <DateField value={customFrom} onChange={setCustomFrom} />
                  <DateField value={customTo} onChange={setCustomTo} />
                </>
              ) : null}
            </div>
          </div>
        <div className="relative" ref={filterRef}>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="flex h-10 items-center gap-2 px-2 text-base text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
          >
            <Filter className="h-5 w-5" aria-hidden="true" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
          {filterOpen ? (
            <div className="absolute left-0 top-full z-20 mt-2 w-72 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
              <div className="mb-3 flex flex-col gap-1">
                <span className="text-xs text-[var(--color-icon-secondary)]">Category</span>
                <Select value={categoryFilter} onChange={setCategoryFilter} options={[{ value: "", label: "All categories" }, ...categoryOptions]} placeholder="All categories" allowCustomValue={false} optionSize="sm" />
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Due from</span>
                  <DateField value={dueFrom} onChange={setDueFrom} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Due to</span>
                  <DateField value={dueTo} onChange={setDueTo} />
                </div>
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <NumberField label="Min amount" currency placeholder="0.00" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
                <NumberField label="Max amount" currency placeholder="0.00" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
              </div>
              <div className="flex justify-between">
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset
                </Button>
                <Button variant="primary" size="sm" onClick={() => setFilterOpen(false)}>
                  Apply
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        </div>
        <button
          type="button"
          onClick={() => setCustomizeOpen(true)}
          className="flex h-10 items-center gap-2 text-base text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
        >
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
          Customize
        </button>
      </div>
      {dateRange ? (
        <div className="mb-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--color-container-background-accent)] px-4 py-2 text-base text-[var(--color-text-global)]">
            Bill Date: {formatUsDate(dateRange.from)}-{formatUsDate(dateRange.to)}
            <button type="button" aria-label="Remove the bill date filter" onClick={() => setDatePreset("all")}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        </div>
      ) : null}

      {showEditForm ? (
        <Card title="Edit bill" className="mb-4">
          <form onSubmit={handleEditSubmit} className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <Select label="Vendor" value={vendorId} onChange={setVendorId} options={vendorOptions} placeholder="Select a vendor" allowCustomValue={false} />
            </div>
            <div className="w-36">
              <InputField label="Bill # (optional)" placeholder="INV-1001" value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
            </div>
            <div className="w-40">
              <InputField label="Bill date" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
            </div>
            <div className="w-40">
              <InputField label="Due date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="w-36">
              <NumberField label="Amount" currency placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="w-48">
              <Select label="Category" value={categoryAccountId} onChange={setCategoryAccountId} options={categoryOptions} placeholder="None" allowCustomValue={false} />
            </div>
            <div className="min-w-[160px] flex-1">
              <InputField label="Memo (optional)" placeholder="What's this for?" value={memo} onChange={(e) => setMemo(e.target.value)} />
            </div>
            <Button variant="primary" type="submit" disabled={!vendorId || amount.trim() === ""}>
              Save changes
            </Button>
            <Button type="button" variant="secondary" onClick={resetEditForm}>
              Cancel
            </Button>
          </form>
        </Card>
      ) : null}

      {selected.size > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 text-sm text-[var(--color-text-global)]">
          <span className="font-medium">{selected.size} selected</span>
          {tab === "OPEN" ? (
            <Button size="sm" variant="primary" onClick={() => setPayingSelected(true)}>
              Pay selected
            </Button>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => void deleteSelected()}>
            Delete
          </Button>
          <button type="button" onClick={() => setSelected(new Set())} className="text-[var(--color-link-action)] hover:underline">
            Clear
          </button>
        </div>
      ) : null}

      <div className="tw-override overflow-auto rounded-lg border border-[var(--color-divider-tertiary)]">
        <table className="w-full min-w-[1000px] border-collapse text-sm">
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className="w-10 px-2 pb-[5px] pt-2 text-left align-middle">
                <input
                  type="checkbox"
                  className="qbo-checkbox"
                  aria-label="Select all bills on this page"
                  disabled={pageRows.length === 0}
                  checked={pageRows.length > 0 && pageRows.every((b) => selected.has(b.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(pageRows.map((b) => b.id)) : new Set())}
                />
              </th>
              {visibleColumns.map((id) => (
                <th key={id} className={`border-l-custom px-2 pb-[5px] pt-2 align-middle ${AMOUNT_COLUMNS.includes(id) ? "text-right" : "text-left"}`}>
                  {id === "source" ? (
                    <span className="inline-flex items-center gap-1">
                      {COLUMN_LABELS[id]}
                      <span title="How this bill was created">
                        <HelpCircle className="h-3 w-3 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                      </span>
                    </span>
                  ) : SORTABLE_COLUMNS.includes(id) ? (
                    <button
                      type="button"
                      onClick={(e) => clickSort(id, e.shiftKey)}
                      title="Click to sort. Shift-click to add a second sort."
                      className={`flex items-center gap-1 hover:text-[var(--color-text-global)] ${AMOUNT_COLUMNS.includes(id) ? "ml-auto" : ""}`}
                    >
                      {COLUMN_LABELS[id]}
                      {listSettings.sortKey === id ? <ChevronDown className={`h-3 w-3 transition-transform ${listSettings.sortDir === "asc" ? "rotate-180" : ""}`} aria-hidden="true" /> : null}
                      {extraSorts.some((s) => s.key === id) ? (
                        <span className="inline-flex items-center text-[10px]">
                          {extraSorts.findIndex((s) => s.key === id) + 2}
                          <ChevronDown className={`h-3 w-3 transition-transform ${extraSorts.find((s) => s.key === id)?.dir === "asc" ? "rotate-180" : ""}`} aria-hidden="true" />
                        </span>
                      ) : null}
                    </button>
                  ) : (
                    COLUMN_LABELS[id]
                  )}
                </th>
              ))}
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {!hydrated ? (
              <tr>
                <td colSpan={visibleColumns.length + 2} className="px-3 py-10 text-center text-sm text-[var(--color-text-primary)]">
                  Loading…
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length + 2} className="px-3 py-16 text-center">
                  <p className="text-lg font-semibold text-[var(--color-text-global)]">No bills found</p>
                  <p className="mt-1 text-base text-[var(--color-text-primary)]">Remove filters to find bills or select Upload files to create bills automatically.</p>
                  <button type="button" onClick={() => setShowNewBillModal(true)} className="mt-2 text-base text-[var(--color-link-action)] hover:underline">
                    Upload files
                  </button>
                </td>
              </tr>
            ) : (
              pageRows.map((bill, index) => (
                <tr
                  key={bill.id}
                  className={`border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)] ${
                    listSettings.alternateRowColor && index % 2 === 1 ? "bg-[var(--color-container-background-accent)]" : ""
                  }`}
                >
                  <td className={`${cellPadding} align-top`}>
                    <input type="checkbox" className="qbo-checkbox" aria-label="Select bill" onMouseDown={(e) => { if (e.shiftKey) e.preventDefault(); }} checked={selected.has(bill.id)} onChange={(e) => toggleRow(bill.id, (e.nativeEvent as MouseEvent).shiftKey)} />
                  </td>
                  {visibleColumns.map((id) => (
                    <td
                      key={id}
                      className={`border-l border-l-dotted border-l-[var(--color-divider-tertiary)] ${cellPadding} align-top text-[13px] text-[var(--color-text-primary)] ${
                        AMOUNT_COLUMNS.includes(id) ? "text-right text-[var(--color-text-global)]" : ""
                      } ${id === "status" && bill.status === "OPEN" && dueStatus(bill.dueDate, localTodayIso()).overdue ? "!text-[var(--color-negative)]" : ""}`}
                    >
                      {id === "vendor" ? (
                        <button type="button" onClick={() => startEdit(bill)} className="text-left font-medium text-[var(--color-text-global)] hover:underline">
                          {columnValue(id, bill)}
                        </button>
                      ) : (
                        columnValue(id, bill)
                      )}
                      {id === "billNo" && paymentReferences(bill.payments) ? <span className="block text-xs">Payment ref {paymentReferences(bill.payments)}</span> : null}
                    </td>
                  ))}
                  <td className={`border-l border-l-dotted border-l-[var(--color-divider-tertiary)] ${cellPadding} align-top text-right`}>
                    <div className="flex justify-end gap-3 text-[13px]">
                      {bill.status !== "PAID" ? (
                        <button type="button" onClick={() => setPayingBill(bill)} className="font-medium text-[var(--color-link-action)] hover:underline">
                          Mark paid
                        </button>
                      ) : null}
                      <button type="button" onClick={() => handleDelete(bill)} className="font-medium text-[var(--color-negative)] hover:underline">
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pageRows.length > 0 ? (
        <div className="mt-1 flex justify-end border-t border-[var(--color-divider-tertiary)] px-3 py-2 text-sm font-semibold text-[var(--color-text-global)]">
          Total: {formatMoney(total)}
          {tab === "OPEN" ? <span className="ml-6">Open balance: {formatMoney(sortedFilteredBills.reduce((sum, b) => sum + b.openBalance, 0))}</span> : null}
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-end gap-3 text-sm text-[var(--color-text-primary)]">
        <span>{sortedFilteredBills.length === 0 ? "0 - 0 of 0 items" : `${pageStart} - ${pageEnd} of ${sortedFilteredBills.length} items`}</span>
        <IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} />
        <span>Page</span>
        <span className="flex h-7 w-8 items-center justify-center rounded border border-[var(--color-divider-tertiary)]">{currentPage}</span>
        <span>of {totalPages}</span>
        <IconButton icon={ChevronRight} label="Next page" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} />
      </div>

      {customizeOpen ? (
        <div className="fixed inset-0 z-40 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setCustomizeOpen(false)} />
          <div className="relative flex h-full w-[560px] max-w-full flex-col bg-[var(--color-container-background-primary)] shadow-xl">
            <div className="relative flex items-center justify-center px-12 py-5">
              <h2 className="text-lg text-[var(--color-text-global)]">Table settings</h2>
              <button type="button" onClick={() => setCustomizeOpen(false)} aria-label="Close" className="absolute right-6 top-1/2 -translate-y-1/2 text-[var(--color-text-global)]">
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-6">
              {(["sort", "rows", "columns"] as const).map((section) => (
                <div key={section} className="border-b border-[var(--color-divider-tertiary)] py-4 last:border-b-0">
                  <button
                    type="button"
                    aria-expanded={openSections[section]}
                    onClick={() => setOpenSections((current) => ({ ...current, [section]: !current[section] }))}
                    className="flex w-full items-center gap-3 text-left text-base font-semibold capitalize text-[var(--color-text-global)]"
                  >
                    <ChevronRight className={`h-4 w-4 text-[var(--color-icon-secondary)] transition-transform ${openSections[section] ? "rotate-90" : ""}`} aria-hidden="true" />
                    {section}
                  </button>

                  {section === "sort" && openSections.sort ? (
                    <div className="mt-4">
                      {[{ key: listSettings.sortKey, dir: listSettings.sortDir, main: true, index: -1 }, ...extraSorts.map((x, index) => ({ ...x, main: false, index }))].map((sort) => {
                        const used = (id: ColumnId) => id !== sort.key && (id === listSettings.sortKey || extraSorts.some((x) => x.key === id));
                        const setKey = (key: ColumnId) => (sort.main ? setListSettings((c) => ({ ...c, sortKey: key })) : setExtraSorts((cur) => cur.map((x, i) => (i === sort.index ? { ...x, key } : x))));
                        const setDir = (dir: "asc" | "desc") => (sort.main ? setListSettings((c) => ({ ...c, sortDir: dir })) : setExtraSorts((cur) => cur.map((x, i) => (i === sort.index ? { ...x, dir } : x))));
                        return (
                          <div key={sort.main ? "main" : sort.key} className="mb-3 flex items-center gap-3">
                            <GripVertical className="h-4 w-4 shrink-0 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                            <div className="flex-1 rounded border border-[var(--color-divider-tertiary)] p-3 shadow-sm">
                              <p className="mb-1 text-sm text-[var(--color-text-primary)]">{sort.main ? "Sort by" : "Then by"}</p>
                              <Select value={sort.key} onChange={(v) => setKey(v as ColumnId)} options={SORTABLE_COLUMNS.filter((id) => !used(id)).map((id) => ({ value: id, label: COLUMN_LABELS[id] }))} placeholder="Sort by" allowCustomValue={false} />
                              <div className="mt-3">
                                <Select
                                  value={sort.dir}
                                  onChange={(v) => setDir(v as "asc" | "desc")}
                                  options={[
                                    { value: "asc", label: "Ascending" },
                                    { value: "desc", label: "Descending" }
                                  ]}
                                  placeholder="Direction"
                                  allowCustomValue={false}
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label="Remove sort"
                              onClick={() => (sort.main ? setListSettings((c) => ({ ...c, sortKey: DEFAULT_LIST_SETTINGS.sortKey, sortDir: DEFAULT_LIST_SETTINGS.sortDir })) : setExtraSorts((cur) => cur.filter((_, i) => i !== sort.index)))}
                              className="text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]"
                            >
                              <Trash2 className="h-5 w-5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        disabled={SORTABLE_COLUMNS.every((id) => id === listSettings.sortKey || extraSorts.some((x) => x.key === id))}
                        onClick={() => {
                          const next = SORTABLE_COLUMNS.find((id) => id !== listSettings.sortKey && !extraSorts.some((x) => x.key === id));
                          if (next) setExtraSorts((current) => [...current, { key: next, dir: "asc" }]);
                        }}
                        className="ml-7 flex items-center gap-2 text-base text-[var(--color-link-action)] hover:underline disabled:cursor-not-allowed disabled:text-[var(--color-text-disabled)] disabled:no-underline"
                      >
                        <span aria-hidden="true">+</span> Add sort
                      </button>
                    </div>
                  ) : null}

                  {section === "rows" && openSections.rows ? (
                    <div className="mt-4 flex flex-col gap-4">
                      <div className="w-[280px]">
                        <p className="mb-1 text-sm text-[var(--color-text-primary)]">Rows per page</p>
                        <Select
                          value={String(listSettings.rowsPerPage)}
                          onChange={(v) => setListSettings((c) => ({ ...c, rowsPerPage: Number(v) }))}
                          options={ROWS_PER_PAGE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
                          placeholder="Rows per page"
                          allowCustomValue={false}
                        />
                      </div>
                      <div className="w-[280px]">
                        <p className="mb-1 text-sm text-[var(--color-text-primary)]">Row height</p>
                        <Select
                          value={listSettings.rowHeight}
                          onChange={(v) => setListSettings((c) => ({ ...c, rowHeight: v as "comfortable" | "compact" }))}
                          options={[
                            { value: "comfortable", label: "Cozy" },
                            { value: "compact", label: "Compact" }
                          ]}
                          placeholder="Row height"
                          allowCustomValue={false}
                        />
                      </div>
                      <Checkbox label="Alternate row color" checked={listSettings.alternateRowColor} onChange={(e) => setListSettings((c) => ({ ...c, alternateRowColor: e.target.checked }))} />
                    </div>
                  ) : null}

                  {section === "columns" && openSections.columns ? (
                    <div className="mt-4">
                      <p className="mb-3 text-base text-[var(--color-text-primary)]">Drag to change the order of columns</p>
                      <div className="flex flex-col">
                        {listSettings.columnOrder.map((id) => (
                          <div
                            key={id}
                            draggable
                            onDragStart={() => {
                              dragColumnRef.current = id;
                            }}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => reorderColumn(id)}
                            className="flex items-center gap-3 py-2 text-base text-[var(--color-text-global)]"
                          >
                            <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--color-icon-secondary)]" aria-hidden="true" />
                            <Checkbox checked={!listSettings.hiddenColumns.includes(id)} onChange={(e) => toggleColumn(id, e.target.checked)} label={COLUMN_LABELS[id]} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {showNewBillModal ? (
        <TransactionFormModal
          initialPayeeId={newBillVendorId}
          initialDraft={billDraft ?? undefined}
          template={billTemplate ?? undefined}
          type="BILL"
          accounts={accounts}
          vendors={vendors}
          nextCheckNumber={1}
          onSaveBill={async (input) => {
            const created = await add({
              vendorId: input.vendorId,
              billNumber: input.billNumber || undefined,
              billDate: input.billDate,
              dueDate: input.dueDate,
              amount: input.amount,
              taxAmount: input.taxAmount,
              className: input.className,
              location: input.location,
              categoryAccountId: input.categoryAccountId,
              memo: input.memo || undefined
            });
            // A bill made from a purchase order closes it.
            if (billDraft?.documentId) {
              await updateDocument(billDraft.documentId, { status: "CLOSED", convertedId: created.id }).catch(() => toast({ variant: "error", title: "Bill saved, but the purchase order is still open" }));
              setBillDraft(null);
            }
            return created.postedTransactionId;
          }}
          onClose={() => {
            setBillTemplate(null);
            setBillDraft(null);
            setShowNewBillModal(false);
            setNewBillVendorId("");
          }}
        />
      ) : null}

      {payingSelected ? (
        <PayBillsModal
          bills={openBills.filter((b) => selected.has(b.id))}
          vendorNameById={vendorNameById}
          accounts={accounts}
          onPay={pay}
          onEnterNewBill={() => {
            setPayingSelected(false);
            setShowNewBillModal(true);
          }}
          onClose={() => {
            setPayingSelected(false);
            setSelected(new Set());
          }}
        />
      ) : null}

      {showPayBills ? (
        <PayBillsModal
          bills={openBills}
          vendorNameById={vendorNameById}
          accounts={accounts}
          onPay={pay}
          onEnterNewBill={() => {
            setShowPayBills(false);
            setShowNewBillModal(true);
          }}
          onClose={() => setShowPayBills(false)}
        />
      ) : null}

      {payingBill ? (
        <PayBillDialog
          bill={payingBill}
          vendorName={vendorNameById.get(payingBill.vendorId) ?? "this vendor"}
          accounts={accounts}
          onConfirm={handleConfirmPay}
          onClose={() => setPayingBill(null)}
        />
      ) : null}
    </>
  );
}

// A real bank/credit account is required to post the payment leg (Dr
// Accounts Payable, Cr Cash-or-Bank) -- this small dialog is the minimum
// needed to collect that, rather than the full "Pay Bills" batch screen
// (PayBillsModal), which isn't wired up to actually schedule payments yet.
function PayBillDialog({
  bill,
  vendorName,
  accounts,
  onConfirm,
  onClose
}: {
  bill: Bill;
  vendorName: string;
  accounts: Account[];
  onConfirm: (paymentAccountId: string, paymentDate: string) => Promise<void>;
  onClose: () => void;
}) {
  const bankAccountOptions = useMemo(
    () => accounts.filter((a) => a.category === "BANK" || a.category === "CREDIT_CARD").map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );
  const [paymentAccountId, setPaymentAccountId] = useState(bankAccountOptions[0]?.value ?? "");
  const [paymentDate, setPaymentDate] = useState(() => localTodayIso());
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentAccountId) return;
    setSubmitting(true);
    try {
      await onConfirm(paymentAccountId, paymentDate);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <div className="w-full max-w-sm rounded-lg bg-[var(--color-container-background-primary)] p-5 shadow-xl">
        <h2 className="mb-1 text-lg font-semibold text-[var(--color-text-global)]">Mark bill paid</h2>
        <p className="mb-4 text-sm text-[var(--color-text-primary)]">
          {formatMoney(bill.openBalance)} to {vendorName}
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <Select label="Payment account" value={paymentAccountId} onChange={setPaymentAccountId} options={bankAccountOptions} placeholder="Select account" allowCustomValue={false} />
          <InputField label="Payment date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!paymentAccountId || submitting}>
              {submitting ? "Marking paid…" : "Mark paid"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
