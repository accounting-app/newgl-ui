"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { OrderChecksLink } from "@/components/accounting/order-checks-link";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { FULL_FORM_PATHS } from "@/lib/accounting/full-form-paths";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Printer, Settings, SlidersHorizontal, Share } from "lucide-react";
import { QBO_OUTLINE_SPLIT_MAIN_BUTTON, QBO_OUTLINE_SPLIT_TOGGLE_BUTTON, QBO_SPLIT_MAIN_BUTTON, QBO_SPLIT_TOGGLE_BUTTON } from "@/components/ui/qbo-button-styles";
import { PageHeader } from "@/components/layout/page-header";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, useLocalCollection, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useBills } from "@/lib/hooks/use-bills";
import { useVendors } from "@/lib/hooks/use-vendors";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { DEBIT_NORMAL_CATEGORIES } from "@/modules/accounting/domain/accounting-reports";
import type { Account, Transaction, TransactionType } from "@/modules/accounting/domain/models";
import { TransactionFormModal } from "@/components/expenses-bills/transaction-form-modal";
import type { TxnFormType } from "@/components/expenses-bills/transaction-form-modal";
import { PayBillsModal } from "@/components/expenses-bills/pay-bills-modal";
import { PrintChecksSetupModal } from "@/components/expenses-bills/print-checks-setup-modal";
import { useUrlState } from "@/lib/url-state";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function signedImpact(account: Account, type: "DEBIT" | "CREDIT", amount: number): number {
  if (DEBIT_NORMAL_CATEGORIES.has(account.category)) return type === "DEBIT" ? amount : -amount;
  return type === "CREDIT" ? amount : -amount;
}

const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  CHECK: "Check",
  DEPOSIT: "Deposit",
  SALES_RECEIPT: "Sales receipt",
  RECEIVE_PAYMENT: "Payment",
  BILL_PAYMENT: "Bill payment",
  REFUND: "Refund",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  JOURNAL_ENTRY: "Journal entry",
  CREDIT_MEMO: "Credit memo",
  VENDOR_CREDIT: "Vendor credit",
  CREDIT_CARD_CREDIT: "Credit card credit"
};

// Matches the reference's exact "All transactions" filter list, not a raw
// dump of every TransactionType (which included Deposit/Sales receipt/
// Transfer/Journal entry -- not things that belong in an *expense*
// transactions filter -- and was missing Bill/Recently paid/Credit card
// payment/Expense (Receipt reminder)). Values with no real TransactionType
// behind them (Bill, Recently paid, Credit card payment, the receipt-
// reminder variant of Expense) are honestly non-matching -- selecting one
// filters to zero rows rather than mislabeling other data as that type,
// since none of those concepts exist in this app yet.
const TRANSACTION_TYPE_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "All transactions" },
  { value: "EXPENSE", label: "Expense" },
  { value: "BILL", label: "Bill" },
  { value: "BILL_PAYMENT", label: "Bill payment" },
  { value: "CHECK", label: "Check" },
  { value: "RECENTLY_PAID", label: "Recently paid" },
  { value: "CREDIT_CARD_PAYMENT", label: "Credit card payment" },
  { value: "EXPENSE_RECEIPT_REMINDER", label: "Expense (Receipt reminder)" }
];

const NEW_TRANSACTION_ITEMS: { type: TxnFormType; label: string }[] = [
  { type: "BILL", label: "Bill" },
  { type: "EXPENSE", label: "Expense" },
  { type: "CHECK", label: "Check" },
  { type: "VENDOR_CREDIT", label: "Vendor credit" },
  { type: "CREDIT_CARD_CREDIT", label: "Credit card credit" }
];

type ColumnId = "date" | "type" | "no" | "payee" | "class" | "location" | "project" | "status" | "method" | "source" | "category" | "memo";
const COLUMN_ORDER: ColumnId[] = ["date", "type", "no", "payee", "class", "location", "project", "status", "method", "source", "category", "memo"];
const COLUMN_LABELS: Record<ColumnId, string> = {
  date: "Date",
  type: "Type",
  no: "No.",
  payee: "Payee",
  class: "Class",
  location: "Location",
  project: "Project",
  status: "Status",
  method: "Method",
  source: "Source",
  category: "Category",
  memo: "Memo"
};
const DEFAULT_COLUMNS: ColumnId[] = ["date", "type", "no", "payee", "category"];

type DateRange = "12m" | "ytd" | "all";

// Real transaction data (this app already tracks it), filtered to expense
// postings -- unlike Vendors/Bills/Mileage, this doesn't need a new
// backend concept. Vendor tagging is still local-only (vendors themselves
// are Phase 1 local data). New transaction opens the real Expense and Check
// forms and saves bills; vendor and card credits can't be saved yet.
export function ExpenseTransactionsPage() {
  const { activeCompany } = useCompany();
  const router = useRouter();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    () =>
      Promise.all([services.transactionService.listTransactions({ status: "POSTED" }), services.accountService.listAccounts()])
        .then(([txns, accts]) => {
          setTransactions(txns);
          setAccounts(accts);
        })
        .finally(() => setLoading(false)),
    [services]
  );
  useEffect(() => {
    void load();
  }, [load]);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const tagsKey = activeCompany ? companyScopedKey(activeCompany.name, "expense-transaction-vendor-tags") : null;
  const { items: vendors } = useVendors();
  const { items: tagRows, add: addTagRow, update: updateTagRow } = useLocalCollection<{ id: string; vendorId: string }>(
    tagsKey ?? "newgl:phase1:pending:tags"
  );
  const tags = useMemo(() => Object.fromEntries(tagRows.map((row) => [row.id, row.vendorId])), [tagRows]);

  function setVendorTag(transactionId: string, vendorId: string) {
    const existing = tagRows.find((row) => row.id === transactionId);
    if (!vendorId) return;
    if (existing) updateTagRow(transactionId, { vendorId });
    else addTagRow({ id: transactionId, vendorId });
  }

  const { items: bills, add: addBill, pay: payBill } = useBills();
  const openBills = useMemo(() => bills.filter((b) => b.status === "OPEN"), [bills]);
  const vendorNameById = useMemo(() => new Map(vendors.map((v) => [v.id, v.name])), [vendors]);

  // -- Toolbar: transaction-type filter, date range, real Filter panel --
  const [typeFilter, setTypeFilter] = useUrlState("type", "");
  const [dateRange, setDateRange] = useUrlState<DateRange>("date", "12m", ["12m", "ytd", "all"]);
  const [categoryFilter, setCategoryFilter] = useUrlState("category", "");
  const [vendorFilter, setVendorFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filterOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) setFilterOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [filterOpen]);

  const rangeStart = useMemo(() => {
    const now = new Date();
    if (dateRange === "12m") return localTodayIso(new Date(now.getFullYear(), now.getMonth() - 12, now.getDate()));
    if (dateRange === "ytd") return `${now.getFullYear()}-01-01`;
    return "0000-01-01";
  }, [dateRange]);

  // Filter panel: expense accounts only. Row dropdown: every account, like QBO.
  const categoryOptions = useMemo(
    () => accounts.filter((a) => a.category === "EXPENSE" || a.category === "OTHER_EXPENSE").map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );
  const allAccountOptions = useMemo(
    () => [...accounts].sort((a, b) => a.name.localeCompare(b.name)).map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );
  const postedBillTxnIds = useMemo(() => new Set(bills.map((b) => b.postedTransactionId).filter(Boolean) as string[]), [bills]);
  const paidBillTxnIds = useMemo(() => new Set(bills.map((b) => b.paymentTransactionId).filter(Boolean) as string[]), [bills]);
  const vendorOptions = useMemo(() => vendors.map((v) => ({ value: v.id, label: v.name })), [vendors]);

  const expenseRows = useMemo(() => {
    return transactions
      // Journal entries are hidden from this list for now (QBO doesn't show them here).
      .filter((txn) => txn.type !== "JOURNAL_ENTRY")
      .filter((txn) => txn.transactionDate >= rangeStart)
      .filter((txn) => {
        if (typeFilter === "") return true;
        if (typeFilter === "BILL") return postedBillTxnIds.has(txn.id);
        if (typeFilter === "RECENTLY_PAID") return paidBillTxnIds.has(txn.id);
        // Credit card payment and receipt reminders don't exist in this app yet.
        if (typeFilter === "CREDIT_CARD_PAYMENT" || typeFilter === "EXPENSE_RECEIPT_REMINDER") return false;
        return txn.type === typeFilter;
      })
      .map((txn) => {
        let expenseAmount = 0;
        let categoryAccountId: string | undefined;
        let categoryAmount = 0;
        let expensePostings = 0;
        txn.postings.forEach((posting) => {
          const account = accountById.get(posting.accountId);
          const isExpenseAccount = !!account && (account.category === "EXPENSE" || account.category === "OTHER_EXPENSE");
          // An expense or check re-categorised to a non-expense account stays in the list.
          const isOutflowLine = (txn.type === "EXPENSE" || txn.type === "CHECK") && posting.type === "DEBIT" && posting.accountId !== txn.sourceAccountId;
          if (!account || (!isExpenseAccount && !isOutflowLine)) return;
          const impact = isExpenseAccount ? signedImpact(account, posting.type, posting.amount) : posting.amount;
          expenseAmount += impact;
          expensePostings += 1;
          if (impact > categoryAmount) {
            categoryAmount = impact;
            categoryAccountId = account.id;
          }
        });
        // A bill payment has no expense line: QBO lists it as money paid out (negative).
        if (txn.type === "BILL_PAYMENT" && expensePostings === 0) {
          expenseAmount = -txn.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0);
        }
        return { txn, expenseAmount, categoryAccountId, expensePostings };
      })
      .filter(({ expenseAmount, txn }) => expenseAmount > 0 || (txn.type === "BILL_PAYMENT" && expenseAmount < 0))
      .filter(({ categoryAccountId }) => categoryFilter === "" || categoryAccountId === categoryFilter)
      .filter(({ txn }) => vendorFilter === "" || tags[txn.id] === vendorFilter)
      .sort((a, b) => b.txn.transactionDate.localeCompare(a.txn.transactionDate));
  }, [transactions, accountById, rangeStart, typeFilter, categoryFilter, vendorFilter, tags, postedBillTxnIds, paidBillTxnIds]);

  function resetFilters() {
    setCategoryFilter("");
    setVendorFilter("");
    setDateRange("12m");
  }

  // -- Columns panel (persisted per company) --
  const columnsKey = activeCompany ? companyScopedKey(activeCompany.name, "expense-transactions-columns") : "newgl:phase1:pending:expense-transactions-columns";
  const [visibleColumns, setVisibleColumns] = usePersistedJSON<ColumnId[]>(columnsKey, DEFAULT_COLUMNS);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const columnsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!columnsOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (columnsRef.current && !columnsRef.current.contains(event.target as Node)) setColumnsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [columnsOpen]);
  function toggleColumn(id: ColumnId, checked: boolean) {
    setVisibleColumns((current) => (checked ? [...current, id] : current.filter((c) => c !== id)));
  }

  function columnValue(id: ColumnId, row: { txn: Transaction; categoryAccountId?: string }): string {
    switch (id) {
      case "date":
        return formatUsDate(row.txn.transactionDate);
      case "type":
        return TRANSACTION_TYPE_LABELS[row.txn.type];
      case "no":
        return row.txn.referenceNumber || "--";
      case "payee":
        return row.txn.payee || "--";
      case "status":
        return row.txn.status.charAt(0) + row.txn.status.slice(1).toLowerCase();
      case "category":
        return row.categoryAccountId ? accountById.get(row.categoryAccountId)?.name ?? "--" : "--";
      case "memo":
        return row.txn.memo || "--";
      default:
        // Class/Location/Project/Method/Source aren't modeled yet -- an
        // honest "--" rather than fabricated data.
        return "--";
    }
  }

  // -- New transaction / Print Checks menus + modals --
  const [newTxnMenuOpen, setNewTxnMenuOpen] = useState(false);
  const newTxnMenuRef = useRef<HTMLDivElement>(null);
  const [printChecksMenuOpen, setPrintChecksMenuOpen] = useState(false);
  const printChecksMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (newTxnMenuRef.current && !newTxnMenuRef.current.contains(event.target as Node)) setNewTxnMenuOpen(false);
      if (printChecksMenuRef.current && !printChecksMenuRef.current.contains(event.target as Node)) setPrintChecksMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [activeFormType, setActiveFormType] = useState<TxnFormType | null>(null);
  const [showPayBills, setShowPayBills] = useState(false);
  const [showPrintSetup, setShowPrintSetup] = useState(false);

  // -- Selection and paging --
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;
  const pageCount = Math.max(1, Math.ceil(expenseRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = expenseRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const allPageSelected = pageRows.length > 0 && pageRows.every((row) => selected.has(row.txn.id));
  useEffect(() => setPage(1), [typeFilter, dateRange, categoryFilter, vendorFilter]);
  const tickRow = useRangeSelect(useMemo(() => expenseRows.map((r) => r.txn.id), [expenseRows]), setSelected);
  function toggleRow(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  function togglePage(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      pageRows.forEach((row) => (checked ? next.add(row.txn.id) : next.delete(row.txn.id)));
      return next;
    });
  }

  // Rows that can't be changed from here: reconciled ones, bills and anything
  // that isn't a plain single-category expense or check.
  const billTransactionIds = useMemo(() => new Set(bills.flatMap((b) => [b.postedTransactionId, b.paymentTransactionId]).filter(Boolean) as string[]), [bills]);
  function lockedReason(row: (typeof expenseRows)[number]): string | null {
    if (billTransactionIds.has(row.txn.id)) return "Change this from Bills";
    if (row.txn.reconcileStatus === "C" || row.txn.reconcileStatus === "R") return "Reconciled transactions can't be changed here";
    if (row.txn.type !== "EXPENSE" && row.txn.type !== "CHECK") return "Open it to change the category";
    if (row.expensePostings !== 1) return "This transaction is split. Open it to change the categories";
    return null;
  }

  async function changeCategory(row: (typeof expenseRows)[number], accountId: string) {
    const { txn } = row;
    if (!accountId || accountId === row.categoryAccountId) return;
    if (accountId === txn.sourceAccountId) {
      toast({ variant: "error", title: "Pick a different category", description: "The category can't be the account the money is paid from." });
      return;
    }
    try {
      await services.transactionService.updateTransaction(txn.id, {
        transactionDate: txn.transactionDate,
        dueDate: txn.dueDate,
        referenceNumber: txn.referenceNumber,
        memo: txn.memo,
        payee: txn.payee,
        accountLabel: txn.accountLabel,
        paymentMethod: txn.paymentMethod,
        details: txn.details,
        sourceAccountId: txn.sourceAccountId,
        postings: txn.postings.map((p) => (p.accountId === row.categoryAccountId ? { ...p, accountId } : p))
      });
      await load();
      toast({ variant: "success", title: "Category updated" });
    } catch (err) {
      toast({ variant: "error", title: "Could not change the category", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function removeTransaction(row: (typeof expenseRows)[number], kind: "delete" | "void") {
    const yes = await requestConfirmation({ warning: true, title: kind === "void" ? "Void transaction" : "Delete transaction", message: `Are you sure you want to ${kind} this transaction?`, confirmLabel: "Yes", cancelLabel: "No" });
    if (!yes) return;
    try {
      if (kind === "void") await services.transactionService.voidTransaction(row.txn.id);
      else {
        const { registerEntries } = await services.registerService.getTransactionDetail(row.txn.id);
        const entry = registerEntries.find((item) => item.accountId === row.txn.sourceAccountId) ?? registerEntries[0];
        if (!entry) throw new Error("This transaction has no register entry to delete.");
        await services.registerService.deleteRegisterEntry(entry.id);
      }
      await load();
      toast({ variant: "success", title: kind === "void" ? "Transaction voided" : "Transaction deleted" });
    } catch (err) {
      toast({ variant: "error", title: `Could not ${kind} this transaction`, description: err instanceof Error ? err.message : undefined });
    }
  }

  // Expense and Check have working full-screen forms; the rest use the pop-up.
  function startTransaction(type: TxnFormType) {
    setNewTxnMenuOpen(false);
    if (type === "EXPENSE") router.push("/expense");
    else if (type === "CHECK") router.push("/check");
    else if (type === "VENDOR_CREDIT") router.push("/vendorcredit");
    else if (type === "CREDIT_CARD_CREDIT") router.push("/cccredit");
    else setActiveFormType(type);
  }

  // What Print and Export write: the ticked rows (or all filtered rows) in the visible columns.
  function outputRows() {
    return selected.size > 0 ? expenseRows.filter((row) => selected.has(row.txn.id)) : expenseRows;
  }
  function listData(): ListData {
    const columns = COLUMN_ORDER.filter((id) => visibleColumns.includes(id));
    const rows = outputRows();
    const total = rows.reduce((sum, row) => sum + row.expenseAmount, 0);
    return {
      title: "Expense transactions",
      columns: [...columns.map((id) => COLUMN_LABELS[id]), "Total", "Vendor tag"],
      rows: [
        ...rows.map((row) => [...columns.map((id) => columnValue(id, row)), formatMoney(row.expenseAmount), vendorNameById.get(tags[row.txn.id]) ?? ""]),
        [...columns.map((_, index) => (index === 1 ? "Total" : "")), formatMoney(total), ""]
      ]
    };
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  return (
    <>
      <PageHeader
        section="Expenses & Pay Bills"
        title="Expense transactions"
        actions={
          <>
            {/* "Purchase notifications" (card receipt reminders) is hidden until bank and card linking (Plaid) exists. */}
            <div className="relative" ref={printChecksMenuRef}>
              <div className="flex">
                <button type="button" className={QBO_OUTLINE_SPLIT_MAIN_BUTTON} onClick={() => setShowPrintSetup(true)}>
                  Print Checks
                </button>
                <button type="button" className={QBO_OUTLINE_SPLIT_TOGGLE_BUTTON} aria-label="More print-checks options" onClick={() => setPrintChecksMenuOpen((v) => !v)}>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {printChecksMenuOpen ? (
                <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setPrintChecksMenuOpen(false);
                      setShowPayBills(true);
                    }}
                    className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                  >
                    Pay bills
                  </button>
                  <OrderChecksLink className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]" disabledClassName="block w-full cursor-not-allowed px-3 py-1.5 text-left text-sm text-[var(--color-text-disabled)]" />
                </div>
              ) : null}
            </div>
            <div className="relative" ref={newTxnMenuRef}>
              <div className="flex">
                <button type="button" className={QBO_SPLIT_MAIN_BUTTON} onClick={() => setNewTxnMenuOpen((v) => !v)}>
                  New transaction
                </button>
                <button type="button" className={QBO_SPLIT_TOGGLE_BUTTON} aria-label="More new-transaction options" onClick={() => setNewTxnMenuOpen((v) => !v)}>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {newTxnMenuOpen ? (
                <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                  {NEW_TRANSACTION_ITEMS.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => startTransaction(item.type)}
                      className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-52">
            <Select
              value={typeFilter}
              onChange={setTypeFilter}
              options={TRANSACTION_TYPE_FILTER_OPTIONS}
              placeholder="All transactions"
              allowCustomValue={false}
              optionSize="sm"
              showCheckmark
            />
          </div>
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className="flex items-center gap-2 px-3 py-1.5 text-base text-[var(--color-text-global)] hover:underline"
            >
              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              Filter
            </button>
            {filterOpen ? (
              <div className="absolute left-0 top-full z-20 mt-2 w-80 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                <div className="mb-3 flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Status</span>
                  <Select value="" onChange={() => {}} options={[{ value: "", label: "All statuses" }]} placeholder="All statuses" allowCustomValue={false} optionSize="sm" />
                </div>
                <div className="mb-3 flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Delivery method</span>
                  <Select value="" onChange={() => {}} options={[{ value: "", label: "Any" }]} placeholder="Any" allowCustomValue={false} optionSize="sm" />
                </div>
                <div className="mb-3 flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Date</span>
                  <Select
                    value={dateRange}
                    onChange={(v) => setDateRange(v as DateRange)}
                    options={[
                      { value: "12m", label: "Last 12 months" },
                      { value: "ytd", label: "This year" },
                      { value: "all", label: "All time" }
                    ]}
                    placeholder="Date range"
                    allowCustomValue={false}
                    optionSize="sm"
                  />
                </div>
                <div className="mb-3 flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Payee</span>
                  <Select value={vendorFilter} onChange={setVendorFilter} options={[{ value: "", label: "All" }, ...vendorOptions]} placeholder="All" allowCustomValue={false} optionSize="sm" />
                </div>
                <div className="mb-3 flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Category</span>
                  <Select value={categoryFilter} onChange={setCategoryFilter} options={[{ value: "", label: "All" }, ...categoryOptions]} placeholder="All" allowCustomValue={false} optionSize="sm" />
                </div>
                <div className="mb-4 flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Project</span>
                  <Select value="" onChange={() => {}} options={[{ value: "", label: "All" }]} placeholder="All" allowCustomValue={false} optionSize="sm" />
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
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="rounded-full border border-[var(--color-ui-primary)] bg-[var(--color-container-background-accent)] px-4 py-1.5 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)]"
          >
            Dates: <span className="font-semibold text-[var(--color-text-global)]">{dateRange === "12m" ? "Last 12 months" : dateRange === "ytd" ? "This year" : "All time"}</span>
          </button>
        </div>
        <div className="flex items-center gap-1">
          <IconButton icon={Share} label="Export" size="lg" disabled={expenseRows.length === 0} onClick={() => downloadCsv(listData(), "expenses")} />
          <IconButton icon={Printer} label="Print" size="lg" disabled={expenseRows.length === 0} onClick={() => printHtml(listPrintHtml(listData(), activeCompany.name))} />
          <div className="relative" ref={columnsRef}>
            <IconButton icon={Settings} label="Columns" size="lg" onClick={() => setColumnsOpen((v) => !v)} />
            {columnsOpen ? (
              <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Columns</p>
                <div className="flex flex-col gap-2">
                  {COLUMN_ORDER.map((id) => (
                    <label key={id} className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
                      <input type="checkbox" checked={visibleColumns.includes(id)} onChange={(e) => toggleColumn(id, e.target.checked)} className="qbo-checkbox" />
                      {COLUMN_LABELS[id]}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="tw-override overflow-auto">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="header-table text-left">
            <tr>
              <th className="w-12 px-3 py-4 align-middle">
                <input type="checkbox" className="qbo-checkbox" aria-label="Select all on this page" checked={allPageSelected} onChange={(e) => togglePage(e.target.checked)} />
              </th>
              {COLUMN_ORDER.filter((id) => visibleColumns.includes(id)).map((id) => (
                <th key={id} className="border-l border-[var(--color-divider-tertiary)] px-3 py-4 text-left align-middle text-[13px] font-semibold uppercase">
                  {COLUMN_LABELS[id]}
                </th>
              ))}
              <th className="border-l border-[var(--color-divider-tertiary)] px-3 py-4 text-right align-middle text-[13px] font-semibold uppercase">Total</th>
              <th className="border-l border-[var(--color-divider-tertiary)] px-3 py-4 text-left align-middle text-[13px] font-semibold uppercase">Vendor tag</th>
              <th className="border-l border-[var(--color-divider-tertiary)] px-3 py-4 text-left align-middle text-[13px] font-semibold uppercase">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {loading ? (
              <tr>
                <td colSpan={visibleColumns.length + 4} className="px-3 py-10 text-center text-sm text-[var(--color-text-primary)]">
                  Loading…
                </td>
              </tr>
            ) : expenseRows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length + 4} className="px-3 py-16 text-center">
                  <p className="text-2xl font-semibold text-[var(--color-text-global)]">No expenses found</p>
                  <p className="mt-2 text-sm text-[var(--color-text-disabled)]">Try to change some filters to see more results.</p>
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const locked = lockedReason(row);
                const lockedBill = billTransactionIds.has(row.txn.id);
                return (
                  <tr key={row.txn.id} className={`border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)] ${row.txn.type === "BILL_PAYMENT" ? "bg-[var(--color-container-background-accent)]" : ""}`}>
                    <td className="px-3 py-2.5 align-middle">
                      <input type="checkbox" className="qbo-checkbox" aria-label="Select transaction" checked={selected.has(row.txn.id)} onMouseDown={keepShiftClick} onChange={(e) => tickRow(row.txn.id, e.target.checked, e)} />
                    </td>
                    {COLUMN_ORDER.filter((id) => visibleColumns.includes(id)).map((id) => (
                      <td key={id} className="border-l border-[var(--color-divider-tertiary)] px-3 py-2.5 align-middle text-sm text-[var(--color-text-primary)]">
                        {id === "category" && row.categoryAccountId ? (
                          <div className="w-64 max-w-full" title={locked ?? undefined}>
                            <Select
                              value={row.categoryAccountId}
                              onChange={(value) => void changeCategory(row, value)}
                              options={allAccountOptions}
                              placeholder="Category"
                              allowCustomValue={false}
                              disabled={locked !== null}
                              optionSize="sm"
                            />
                          </div>
                        ) : (
                          columnValue(id, row)
                        )}
                      </td>
                    ))}
                    <td className="border-l border-[var(--color-divider-tertiary)] px-3 py-2.5 text-right align-middle text-sm text-[var(--color-text-global)]">
                      {formatMoney(row.expenseAmount)}
                    </td>
                    <td className="w-44 border-l border-[var(--color-divider-tertiary)] px-3 py-2.5 align-middle">
                      <Select
                        value={tags[row.txn.id] ?? ""}
                        onChange={(value) => setVendorTag(row.txn.id, value)}
                        options={[{ value: "", label: "None" }, ...vendorOptions]}
                        placeholder="None"
                        allowCustomValue={false}
                        optionSize="sm"
                      />
                    </td>
                    <td className="whitespace-nowrap border-l border-[var(--color-divider-tertiary)] px-3 py-2.5 align-middle text-sm">
                      <span className="flex items-center gap-2">
                        {FULL_FORM_PATHS[row.txn.type] ? (
                          <Link href={`${FULL_FORM_PATHS[row.txn.type]}?txnId=${row.txn.id}`} className="font-medium text-[var(--color-link-action)] hover:underline">
                            View/Edit
                          </Link>
                        ) : (
                          <span className="text-[var(--color-text-disabled)]">--</span>
                        )}
                        <DropdownMenu
                          trigger={(props) => (
                            <button type="button" {...props} aria-label="More actions" className="text-[var(--color-link-action)]">
                              <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                          items={[
                            { label: "Void", disabled: lockedBill, onSelect: () => void removeTransaction(row, "void") },
                            { label: "Delete", disabled: lockedBill, onSelect: () => void removeTransaction(row, "delete") }
                          ]}
                        />
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {!loading && expenseRows.length > 0 ? (
            <tfoot>
              <tr className="border-t-2 border-[var(--color-divider-tertiary)] text-sm text-[var(--color-text-global)]">
                <td className="px-3 py-3" />
                {COLUMN_ORDER.filter((id) => visibleColumns.includes(id)).map((id, index) => (
                  <td key={id} className="px-3 py-3">
                    {index === 1 ? "Total" : ""}
                  </td>
                ))}
                <td className="px-3 py-3 text-right">{formatMoney(expenseRows.reduce((sum, row) => sum + row.expenseAmount, 0))}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      {expenseRows.length > 0 ? (
        <div className="mt-4 flex items-center justify-end gap-8 pr-4 text-sm">
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage(1)} className="text-[var(--color-link-action)] disabled:text-[var(--color-text-disabled)]">First</button>
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="text-[var(--color-link-action)] disabled:text-[var(--color-text-disabled)]">Previous</button>
          <span className="font-semibold text-[var(--color-text-global)]">
            {(currentPage - 1) * PAGE_SIZE + 1} - {Math.min(currentPage * PAGE_SIZE, expenseRows.length)} of {expenseRows.length}
          </span>
          <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} className="text-[var(--color-link-action)] disabled:text-[var(--color-text-disabled)]">Next</button>
          <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(pageCount)} className="text-[var(--color-link-action)] disabled:text-[var(--color-text-disabled)]">Last</button>
        </div>
      ) : null}

      {activeFormType ? (
        <TransactionFormModal
          type={activeFormType}
          accounts={accounts}
          vendors={vendors}
          nextCheckNumber={9}
          onSaveBill={async (input) => {
            await addBill({ ...input, billNumber: input.billNumber || undefined, memo: input.memo || undefined });
            await load();
          }}
          onClose={() => setActiveFormType(null)}
        />
      ) : null}
      {showPayBills ? (
        <PayBillsModal
          bills={openBills}
          vendorNameById={vendorNameById}
          accounts={accounts}
          onPay={payBill}
          onEnterNewBill={() => {
            setShowPayBills(false);
            setActiveFormType("BILL");
          }}
          onClose={() => setShowPayBills(false)}
        />
      ) : null}
      {showPrintSetup ? <PrintChecksSetupModal companyName={activeCompany.name} onClose={() => setShowPrintSetup(false)} /> : null}
    </>
  );
}
