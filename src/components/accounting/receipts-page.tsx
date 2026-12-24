"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { externalServices } from "@/lib/external-services";
import { ReceiptsEmailDialog } from "@/components/accounting/receipts-email-dialog";
import { googleDriveConfigured, pickReceiptsFromGoogleDrive } from "@/lib/services/google-drive-picker";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronUp, Filter as FilterIcon, HelpCircle, MessageSquarePlus, SlidersHorizontal, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { NumberField } from "@/components/ui/number-field";
import { DateField } from "@/components/ui/date-field";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { Checkbox } from "@/components/ui/checkbox";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useRouter } from "next/navigation";
import { useVendors } from "@/lib/hooks/use-vendors";
import { useReceipts } from "@/lib/hooks/use-receipts";
import type { ReceiptRecord } from "@/lib/services/receipts-service";
import { fetchReceiptFileUrl } from "@/lib/services/receipts-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { isRegisterAccountCategory } from "@/modules/accounting/presentation/transaction-type-policy";
import type { Account } from "@/modules/accounting/domain/models";
import { useUrlState } from "@/lib/url-state";

const PAGE_SIZE = 25;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isReviewed(receipt: ReceiptRecord): boolean {
  return Boolean(receipt.vendorId && receipt.categoryAccountId && receipt.amount);
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Phase 1.5, Step 5: real persistence -- the file itself now lives in
// Supabase Storage, reviewed manually (vendor/payment account/category/
// amount); there's still no OCR auto-fill (a real AI feature, out of
// scope for now). See @/lib/hooks/use-receipts and
// newgl-specs/plans/qbo-free-features/QBO_FREE_FEATURES_PLAN.md.
type ReceiptColumn = "date" | "vendor" | "payment" | "category";
const RECEIPT_COLUMN_LABELS: Record<ReceiptColumn, string> = { date: "Date", vendor: "Vendor", payment: "Payment account", category: "Category" };
// Classes that hide one optional column (cell 1 = checkbox, 2 = receipt, 3 = date, 4 = vendor, 5 = payment account, 6 = amount, 7 = category, 8 = action). Written out in full so Tailwind generates them.
const RECEIPT_COLUMN_HIDE: Record<ReceiptColumn, string> = {
  date: "[&_td:nth-child(3)]:hidden [&_th:nth-child(3)]:hidden",
  vendor: "[&_td:nth-child(4)]:hidden [&_th:nth-child(4)]:hidden",
  payment: "[&_td:nth-child(5)]:hidden [&_th:nth-child(5)]:hidden",
  category: "[&_td:nth-child(7)]:hidden [&_th:nth-child(7)]:hidden"
};

export function ReceiptsPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  const categoryOptions = useMemo(
    () => accounts.filter((a) => a.category === "EXPENSE" || a.category === "OTHER_EXPENSE").map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );
  const paymentAccountOptions = useMemo(
    () => accounts.filter((a) => isRegisterAccountCategory(a.category)).map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );
  const accountNameById = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const router = useRouter();
  const { items: vendors } = useVendors();
  const vendorOptions = useMemo(() => vendors.map((v) => ({ value: v.id, label: v.name })), [vendors]);
  const vendorNameById = useMemo(() => new Map(vendors.map((v) => [v.id, v.name])), [vendors]);

  const { items: receipts, hydrated, add, update, remove } = useReceipts();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [tab, setTab] = useUrlState<"review" | "reviewed">("tab", "review", ["review", "reviewed"]);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
  const [showEmailSettings, setShowEmailSettings] = useState(false);
  const uploadMenuRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!uploadMenuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (uploadMenuRef.current && !uploadMenuRef.current.contains(event.target as Node)) setUploadMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setUploadMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [uploadMenuOpen]);

  // -- Filter, sort and selection (all on this screen, nothing saved) --
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  // Customize: which optional columns show (kept per company in this browser).
  const [hiddenColumns, setHiddenColumns] = usePersistedJSON<ReceiptColumn[]>(activeCompany ? companyScopedKey(activeCompany.name, "receipts-columns") : "newgl:phase1:pending:receipts-columns", []);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const customizeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!customizeOpen) return;
    const close = (event: MouseEvent) => { if (customizeRef.current && !customizeRef.current.contains(event.target as Node)) setCustomizeOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [customizeOpen]);
  const [vendorFilter, setVendorFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useUrlState("category", "");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const activeFilterCount = [vendorFilter, paymentFilter, categoryFilter, dateFrom, dateTo, minAmount, maxAmount].filter((v) => v !== "").length;
  function resetFilters() {
    setVendorFilter("");
    setPaymentFilter("");
    setCategoryFilter("");
    setDateFrom("");
    setDateTo("");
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

  type SortKey = "file" | "date" | "vendor" | "amount";
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "date" ? "desc" : "asc");
    }
  }
  function SortMark({ column }: { column: SortKey }) {
    if (sortKey !== column) return null;
    return sortDir === "asc" ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />;
  }

  const filtered = useMemo(() => {
    const min = minAmount.trim() === "" ? null : Number(minAmount);
    const max = maxAmount.trim() === "" ? null : Number(maxAmount);
    return receipts.filter(
      (r) =>
        (vendorFilter === "" || r.vendorId === vendorFilter) &&
        (paymentFilter === "" || r.paymentAccountId === paymentFilter) &&
        (categoryFilter === "" || r.categoryAccountId === categoryFilter) &&
        (dateFrom === "" || r.uploadedAt.slice(0, 10) >= dateFrom) &&
        (dateTo === "" || r.uploadedAt.slice(0, 10) <= dateTo) &&
        (min === null || !Number.isFinite(min) || (r.amount ?? 0) >= min) &&
        (max === null || !Number.isFinite(max) || (r.amount ?? 0) <= max)
    );
  }, [receipts, vendorFilter, paymentFilter, categoryFilter, dateFrom, dateTo, minAmount, maxAmount]);
  const sortRows = (rows: ReceiptRecord[]) =>
    [...rows].sort((a, b) => {
      let diff = 0;
      if (sortKey === "file") diff = a.fileName.localeCompare(b.fileName);
      else if (sortKey === "date") diff = a.uploadedAt.localeCompare(b.uploadedAt);
      else if (sortKey === "vendor") diff = (vendorNameById.get(a.vendorId ?? "") ?? "").localeCompare(vendorNameById.get(b.vendorId ?? "") ?? "");
      else diff = (a.amount ?? 0) - (b.amount ?? 0);
      return sortDir === "asc" ? diff : -diff;
    });
  const forReview = useMemo(() => sortRows(filtered.filter((r) => !isReviewed(r))), [filtered, sortKey, sortDir, vendorNameById]); // eslint-disable-line react-hooks/exhaustive-deps
  const reviewed = useMemo(() => sortRows(filtered.filter(isReviewed)), [filtered, sortKey, sortDir, vendorNameById]); // eslint-disable-line react-hooks/exhaustive-deps
  const visible = tab === "review" ? forReview : reviewed;

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const tickReceipt = useRangeSelect(() => pageRows.map((r) => r.id), setSelected);
  useEffect(() => setSelected(new Set()), [tab, page, vendorFilter, paymentFilter, categoryFilter, dateFrom, dateTo, minAmount, maxAmount]);
  function toggleRow(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const [bulkCategory, setBulkCategory] = useState("");
  async function deleteSelected() {
    const ids = [...selected];
    const yes = await requestConfirmation({
      warning: true,
      title: ids.length === 1 ? "Delete receipt" : `Delete ${ids.length} receipts`,
      message: `Are you sure you want to delete ${ids.length === 1 ? "this receipt" : `these ${ids.length} receipts`}?`,
      confirmLabel: "Yes",
      cancelLabel: "No"
    });
    if (!yes) return;
    let done = 0;
    for (const id of ids) {
      try {
        await remove(id);
        done += 1;
      } catch {
        // counted below
      }
    }
    setSelected(new Set());
    toast(done === ids.length ? { variant: "success", title: done === 1 ? "Receipt deleted" : `${done} receipts deleted` } : { variant: "error", title: `Deleted ${done} of ${ids.length} receipts` });
  }
  async function setCategoryForSelected(accountId: string) {
    if (!accountId) return;
    const ids = [...selected];
    let done = 0;
    for (const id of ids) {
      try {
        await update(id, { categoryAccountId: accountId });
        done += 1;
      } catch {
        // counted below
      }
    }
    setBulkCategory("");
    setSelected(new Set());
    toast(done === ids.length ? { variant: "success", title: `Category set on ${done} ${done === 1 ? "receipt" : "receipts"}` } : { variant: "error", title: `Updated ${done} of ${ids.length} receipts` });
  }
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = visible.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, visible.length);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => setPage(1), [vendorFilter, paymentFilter, categoryFilter, dateFrom, dateTo, minAmount, maxAmount]);

  function switchTab(next: "review" | "reviewed") {
    setTab(next);
    setPage(1);
  }

  async function handleFileSelected(file: File) {
    try {
      await add(file);
      setPage(1);
      toast({ variant: "success", title: "Receipt added", description: "Fill in the details below to move it to Reviewed." });
    } catch (err) {
      toast({ variant: "error", title: "Could not upload this receipt", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function handleDrivePick() {
    try {
      const files = await pickReceiptsFromGoogleDrive();
      for (const file of files) await add(file);
      if (files.length > 0) {
        setPage(1);
        toast({ variant: "success", title: `${files.length} ${files.length === 1 ? "receipt" : "receipts"} added from Google Drive` });
      }
    } catch (err) {
      toast({ variant: "error", title: "Could not add from Google Drive", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function handleView(receipt: ReceiptRecord) {
    try {
      const url = await fetchReceiptFileUrl(receipt.id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast({ variant: "error", title: "Could not open this receipt", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function handleUpdate(receiptId: string, patch: Parameters<typeof update>[1]) {
    try {
      await update(receiptId, patch);
    } catch (err) {
      toast({ variant: "error", title: "Could not save this receipt", description: err instanceof Error ? err.message : undefined });
    }
  }

  // RIGHTTOOL #304 Create Vendor Credit from Receipts
  // RightTool "Create Vendor Credit from Receipts": the credit form opens filled with this receipt's vendor, amount and category.
  function createVendorCredit(receipt: { vendorId?: string | null; amount?: number | null; categoryAccountId?: string | null; fileName: string }) {
    try {
      window.localStorage.setItem("newgl:credit-copy:v1:vendorcredit", JSON.stringify({
        payee: receipt.vendorId ? vendorNameById.get(receipt.vendorId) ?? "" : "",
        memo: receipt.fileName,
        lines: [{ accountId: receipt.categoryAccountId ?? "", description: receipt.fileName, amount: receipt.amount != null ? receipt.amount.toFixed(2) : "" }]
      }));
    } catch {
      // storage unavailable: the form simply opens empty
    }
    router.push("/vendorcredit?copy=1");
  }

  async function handleDelete(receiptId: string) {
    try {
      await remove(receiptId);
      toast({ variant: "success", title: "Receipt deleted" });
    } catch (err) {
      toast({ variant: "error", title: "Could not delete this receipt", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  return (
    <>
      {/* Header */}
      <PageBreadcrumb section="Accounting" title="Receipts" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>
          Receipts
          <HelpCircle className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </h1>
        <div className="flex items-center gap-4">
          <button type="button" disabled={!externalServices.email} title={externalServices.email ? undefined : "Email receipts aren't switched on yet."} onClick={() => setShowEmailSettings(true)} className="text-sm font-medium text-[var(--color-link-action)] hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50">
            Manage email settings
          </button>
          <FeedbackButton
            className="flex cursor-not-allowed items-center gap-1.5 text-sm font-medium text-[var(--color-text-disabled)]"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            Give feedback
          </FeedbackButton>
          <div className="relative" ref={uploadMenuRef}>
            <Button onClick={() => setUploadMenuOpen((v) => !v)} className="flex items-center gap-1.5">
              Upload receipts
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
            {uploadMenuOpen ? (
              <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setUploadMenuOpen(false);
                    inputRef.current?.click();
                  }}
                  className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                >
                  Upload receipts
                </button>
                <button
                  type="button"
                  disabled={!googleDriveConfigured()}
                  title={googleDriveConfigured() ? undefined : "Google Drive isn't set up on this server yet"}
                  onClick={() => {
                    setUploadMenuOpen(false);
                    void handleDrivePick();
                  }}
                  className={`block w-full px-3 py-1.5 text-left text-sm ${googleDriveConfigured() ? "text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]" : "cursor-not-allowed text-[var(--color-text-disabled)]"}`}
                >
                  Upload from Google Drive
                </button>
              </div>
            ) : null}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) handleFileSelected(file);
            }}
          />
        </div>
      </div>

      {/* The company's receipts email address is managed under "Manage email settings" above. */}
      {showEmailSettings ? <ReceiptsEmailDialog onClose={() => setShowEmailSettings(false)} /> : null}

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFileSelected(file);
        }}
        className={`mb-4 flex flex-col items-center gap-3 rounded border border-dashed bg-[var(--color-container-background-accent)] py-6 text-center transition-colors ${
          isDragOver ? "border-[var(--color-ui-primary)]" : "border-[var(--color-field-border)]"
        }`}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-container-background-secondary)] text-[var(--color-ui-primary)]" aria-hidden="true">
          <Upload className="h-6 w-6" />
        </span>
        <p className="text-sm font-semibold text-[var(--color-text-global)]">Upload from computer</p>
        <p className="text-sm text-[var(--color-text-primary)]">Drag and drop documents anywhere in the dotted lines or select another option</p>
        <Button variant="secondary" onClick={() => inputRef.current?.click()}>
          <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Upload from this device
        </Button>
        <p className="text-xs text-[var(--color-icon-secondary)]">Supported formats: PDF, PNG, JPEG, HEIC.</p>
      </div>

      {/* Tabs */}
      <div className="mb-2 flex gap-4 border-b border-[var(--color-divider-tertiary)]">
        <button
          type="button"
          onClick={() => switchTab("review")}
          className={`border-b-2 px-1 pb-2 text-sm font-medium transition-colors ${
            tab === "review" ? "border-[var(--color-ui-primary)] text-[var(--color-text-global)]" : "border-transparent text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
          }`}
        >
          For review
        </button>
        <button
          type="button"
          onClick={() => switchTab("reviewed")}
          className={`border-b-2 px-1 pb-2 text-sm font-medium transition-colors ${
            tab === "reviewed" ? "border-[var(--color-ui-primary)] text-[var(--color-text-global)]" : "border-transparent text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
          }`}
        >
          Reviewed
        </button>
      </div>

      {/* Toolbar */}
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="relative" ref={filterRef}>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
          >
            <FilterIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
          {filterOpen ? (
            <div className="absolute left-0 top-full z-20 mt-2 w-72 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
              <div className="mb-3 flex flex-col gap-1">
                <span className="text-xs text-[var(--color-icon-secondary)]">Vendor</span>
                <Select value={vendorFilter} onChange={setVendorFilter} options={[{ value: "", label: "All vendors" }, ...vendorOptions]} placeholder="All vendors" allowCustomValue={false} optionSize="sm" />
              </div>
              <div className="mb-3 flex flex-col gap-1">
                <span className="text-xs text-[var(--color-icon-secondary)]">Payment account</span>
                <Select value={paymentFilter} onChange={setPaymentFilter} options={[{ value: "", label: "All accounts" }, ...paymentAccountOptions]} placeholder="All accounts" allowCustomValue={false} optionSize="sm" />
              </div>
              <div className="mb-3 flex flex-col gap-1">
                <span className="text-xs text-[var(--color-icon-secondary)]">Category</span>
                <Select value={categoryFilter} onChange={setCategoryFilter} options={[{ value: "", label: "All categories" }, ...categoryOptions]} placeholder="All categories" allowCustomValue={false} optionSize="sm" />
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Added from</span>
                  <DateField value={dateFrom} onChange={setDateFrom} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-icon-secondary)]">Added to</span>
                  <DateField value={dateTo} onChange={setDateTo} />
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
        <div className="relative" ref={customizeRef}>
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            aria-expanded={customizeOpen}
            className="flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Customize
          </button>
          {customizeOpen ? (
            <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
              <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Columns</p>
              <div className="flex flex-col gap-2">
                {(Object.keys(RECEIPT_COLUMN_LABELS) as ReceiptColumn[]).map((id) => (
                  <Checkbox key={id} label={RECEIPT_COLUMN_LABELS[id]} checked={!hiddenColumns.includes(id)} onChange={(e) => setHiddenColumns((current) => (e.target.checked ? current.filter((c) => c !== id) : [...current, id]))} />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 text-sm text-[var(--color-text-global)]">
          <span className="font-medium">{selected.size} selected</span>
          <div className="w-52">
            <Select value={bulkCategory} onChange={(v) => void setCategoryForSelected(v)} options={categoryOptions} placeholder="Set category" allowCustomValue={false} optionSize="sm" />
          </div>
          <Button size="sm" variant="secondary" onClick={() => void deleteSelected()}>
            Delete
          </Button>
          <button type="button" onClick={() => setSelected(new Set())} className="text-[var(--color-link-action)] hover:underline">
            Clear
          </button>
        </div>
      ) : null}

      {/* Table -- same header-table/content-table styling used across
          /register and the other Accounting screens, so the app's tables
          stay visually consistent whether they're QBO-parity screens or
          the original register. Column set and row count stay the same
          shape whether the tab has data or not -- only the tbody content
          swaps between real rows and the empty-state message. */}
      <div className="tw-override overflow-auto rounded-lg border border-[var(--color-divider-tertiary)]">
        <table className={`w-full min-w-[1000px] border-collapse text-sm ${hiddenColumns.map((id) => RECEIPT_COLUMN_HIDE[id]).join(" ")}`}>
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className="w-10 px-2 pb-[5px] pt-2 text-left align-middle">
                <input
                  type="checkbox"
                  className="qbo-checkbox"
                  aria-label="Select all receipts on this page"
                  disabled={pageRows.length === 0}
                  checked={pageRows.length > 0 && pageRows.every((r) => selected.has(r.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(pageRows.map((r) => r.id)) : new Set())}
                />
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                <button type="button" onClick={() => toggleSort("file")} className="inline-flex items-center gap-1 hover:text-[var(--color-text-global)]">Receipt <SortMark column="file" /></button>
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                <button type="button" onClick={() => toggleSort("date")} className="inline-flex items-center gap-1 hover:text-[var(--color-text-global)]">Date <SortMark column="date" /></button>
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                <button type="button" onClick={() => toggleSort("vendor")} className="inline-flex items-center gap-1 hover:text-[var(--color-text-global)]">Vendor <SortMark column="vendor" /></button>
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Payment account</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">
                <button type="button" onClick={() => toggleSort("amount")} className="ml-auto inline-flex items-center gap-1 hover:text-[var(--color-text-global)]">Amount / Tax <SortMark column="amount" /></button>
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Category</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {!hydrated ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-sm text-[var(--color-text-primary)]">
                  Loading…
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-14 text-center">
                  <p className="text-base font-semibold text-[var(--color-text-global)]">
                    {activeFilterCount > 0 ? "No receipts match these filters" : tab === "review" ? "Add new receipts to get started" : "No reviewed receipts yet"}
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-text-disabled)]">
                    {activeFilterCount > 0
                      ? "Try to change some filters to see more results."
                      : tab === "review"
                      ? "We'll pull out the info so you can review it and add it to your books."
                      : "Fill in vendor, category, and amount on a receipt to mark it reviewed."}
                  </p>
                </td>
              </tr>
            ) : (
              pageRows.map((receipt) => (
                <tr key={receipt.id} className="border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                  <td className="p-2 align-top">
                    <input type="checkbox" className="qbo-checkbox" aria-label="Select receipt" checked={selected.has(receipt.id)} onMouseDown={keepShiftClick} onChange={(e) => tickReceipt(receipt.id, e.target.checked, e)} />
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-global)]">
                    <button type="button" onClick={() => handleView(receipt)} className="text-left hover:underline">
                      {receipt.fileName}
                    </button>
                    <p className="text-xs text-[var(--color-icon-secondary)]">{formatBytes(receipt.fileSizeBytes)}</p>
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">
                    {new Date(receipt.uploadedAt).toLocaleDateString()}
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] w-40 p-2 align-top">
                    {tab === "review" ? (
                      <Select
                        value={receipt.vendorId ?? ""}
                        onChange={(v) => handleUpdate(receipt.id, { vendorId: v || null })}
                        options={vendorOptions}
                        placeholder="Select vendor"
                        allowCustomValue={false}
                        optionSize="sm"
                      />
                    ) : (
                      <span className="text-[13px] text-[var(--color-text-primary)]">{vendorNameById.get(receipt.vendorId ?? "") ?? "--"}</span>
                    )}
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] w-40 p-2 align-top">
                    {tab === "review" ? (
                      <Select
                        value={receipt.paymentAccountId ?? ""}
                        onChange={(v) => handleUpdate(receipt.id, { paymentAccountId: v || null })}
                        options={paymentAccountOptions}
                        placeholder="Select account"
                        allowCustomValue={false}
                        optionSize="sm"
                      />
                    ) : (
                      <span className="text-[13px] text-[var(--color-text-primary)]">{accountNameById.get(receipt.paymentAccountId ?? "") ?? "--"}</span>
                    )}
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] w-32 p-2 align-top text-right">
                    {tab === "review" ? (
                      <NumberField
                        currency
                        placeholder="0.00"
                        value={receipt.amount != null ? String(receipt.amount) : ""}
                        onChange={(e) => handleUpdate(receipt.id, { amount: Number(e.target.value) || null })}
                        size="sm"
                      />
                    ) : (
                      <span className="text-[13px] text-[var(--color-text-global)]">{receipt.amount != null ? formatMoney(receipt.amount) : "--"}</span>
                    )}
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] w-40 p-2 align-top">
                    {tab === "review" ? (
                      <Select
                        value={receipt.categoryAccountId ?? ""}
                        onChange={(v) => handleUpdate(receipt.id, { categoryAccountId: v || null })}
                        options={categoryOptions}
                        placeholder="Select category"
                        allowCustomValue={false}
                        optionSize="sm"
                      />
                    ) : (
                      <span className="text-[13px] text-[var(--color-text-primary)]">{accountNameById.get(receipt.categoryAccountId ?? "") ?? "--"}</span>
                    )}
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right">
                    {tab === "review" ? (
                      <button type="button" title="Start a vendor credit from this receipt" onClick={() => createVendorCredit(receipt)} className="mr-3 text-sm font-medium text-[var(--color-link-action)] hover:underline">
                        Create vendor credit
                      </button>
                    ) : null}
                    <button type="button" onClick={() => handleDelete(receipt.id)} className="text-sm font-medium text-[var(--color-negative)] hover:underline">
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination footer */}
      <div className="mt-2 flex items-center justify-between gap-3 text-sm text-[var(--color-text-primary)]">
        <span>{visible.length === 0 ? "0 - 0 of 0 items" : `${pageStart} - ${pageEnd} of ${visible.length} items`}</span>
        <div className="flex items-center gap-2">
          <IconButton icon={ChevronsLeft} label="First page" size="sm" disabled={currentPage <= 1} onClick={() => setPage(1)} />
          <IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} />
          <span className="flex items-center gap-1.5">
            Page
            <span className="flex h-7 w-10 items-center justify-center rounded border border-[var(--color-divider-tertiary)]">{currentPage}</span>
            of {totalPages}
          </span>
          <IconButton icon={ChevronRight} label="Next page" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} />
          <IconButton icon={ChevronsRight} label="Last page" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(totalPages)} />
        </div>
      </div>
    </>
  );
}
