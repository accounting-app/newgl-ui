"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Filter, Image as ImageIcon, Maximize2, X, Package, Pencil, Printer, RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { FilterSelect } from "@/components/ui/filter-select";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { COLUMN_LABEL, DEFAULT_ITEMS_VIEW, ItemsCustomizePanel, normalizeView, type ItemColumnKey, type ItemsView } from "@/components/sales/items-customize-panel";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useVendors } from "@/lib/hooks/use-vendors";
import { BatchAccountsPanel } from "@/components/sales/batch-accounts-panel";
import { CategoryFormPanel } from "@/components/sales/category-form-panel";
import { useProductCategories } from "@/lib/hooks/use-product-categories";
import { listPrintHtml, type ListData } from "@/lib/export/list-export";
import { downloadItemsCsv, itemsExportFileName, itemsToCsv } from "@/lib/export/items-export";
import { printHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";
import { adjustProductQuantity, type CreateProductInput, type ProductOrService, type UpdateProductInput } from "@/lib/services/products-services-service";
import { useCompany } from "@/lib/company/company-provider";
import { AdjustQuantityModal, BulkAdjustQuantitiesModal, ItemAuditLogModal } from "@/components/sales/item-dialogs";
import { ItemFormPanel, type ItemKind } from "@/components/sales/item-form-panel";
import { useSalesData } from "@/components/sales/use-sales-data";
import { useUrlState } from "@/lib/url-state";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Phase 1.5, Step 6: real Products & Services list, plus a real "Import
// items" CSV wizard (thin config of the shared CsvImportWizard, same as
// Vendors'/Customers').
export function ProductsServicesPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { productsServices, addProductOrService, updateProductOrService, removeProduct, refreshProductsServices: refreshItems } = useSalesData();

  const router = useRouter();
  const { categories, add: addCategory, refresh: refreshCategories } = useProductCategories();
  const [quickEdit, setQuickEdit] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Partial<Record<ItemColumnKey, string>>>>({});
  const [showAssign, setShowAssign] = useState(false);
  const [assignCategory, setAssignCategory] = useState("");
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => { void getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([])); }, []);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ProductOrService | null>(null);
  const [search, setSearch] = useUrlState("q", "");
  const [typeFilter, setTypeFilter] = useUrlState("type", "all");
  const [status, setStatus] = useUrlState("status", "active");
  const [categoryFilter, setCategoryFilter] = useUrlState("category", "all");
  const [rawView, setView] = usePersistedJSON<ItemsView>(activeCompany ? companyScopedKey(activeCompany.name, "items-list-view") : "newgl:phase1:pending:items-list-view", DEFAULT_ITEMS_VIEW);
  const view = normalizeView(rawView);
  const [showCustomize, setShowCustomize] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const { items: vendors } = useVendors();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Ids in the order shown, for Shift-click ranges. The hook sits up here, above the early returns below.
  const shownIds = useRef<string[]>([]);
  const tickItem = useRangeSelect(() => shownIds.current, setSelected);
  const [showBatch, setShowBatch] = useState(false);
  const [adjusting, setAdjusting] = useState<ProductOrService | null>(null);
  const [bulkAdjustOpen, setBulkAdjustOpen] = useState(false);
  const [auditFor, setAuditFor] = useState<ProductOrService | null>(null);
  const [kind, setKind] = useState<ItemKind>("SERVICE");
  // QBO's address (/items?jobId=sales-payments&itemId=new&itemType=SERVICE) and "Add product or service" open the form straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== "1" && params.get("itemId") !== "new") return;
    setKind(params.get("itemType") === "INVENTORY" ? "INVENTORY" : params.get("itemType") === "NON_INVENTORY" || params.get("type") === "product" ? "NON_INVENTORY" : "SERVICE");
    setShowForm(true);
  }, []);
  const openForm = (next: ItemKind = "SERVICE") => { setKind(next); setShowForm(true); };
  const importItems = () => router.push("/create-items");
  const refreshList = async () => { await refreshItems(); setUpdatedAt(Date.now()); };

  async function saveItem(input: CreateProductInput) {
    await addProductOrService(input);
    toast({ variant: "success", title: "Item created" });
  }

  async function handleTaxable(id: string, taxable: boolean) {
    try {
      await updateProductOrService(id, { taxable });
    } catch (err) {
      toast({ variant: "error", title: "Could not update this item", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function handleDelete(id: string) {
    try {
      await removeProduct(id);
      toast({ variant: "success", title: "Item deleted" });
    } catch (err) {
      toast({ variant: "error", title: "Could not delete this item", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  if (productsServices.length === 0) {
    return (
      <>
      <div className="flex flex-col gap-8 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-10 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <h2 className="text-4xl font-semibold leading-tight text-[var(--color-text-global)]">Get started with products and services</h2>
          <p className="mt-3 text-sm text-[var(--color-text-primary)]">Save time creating your next invoice by adding items.</p>
          <ul className="mt-5 flex flex-col gap-2 text-sm text-[var(--color-text-primary)]">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
              Categorize products and services to manage items efficiently
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
              Reuse saved item details on your next invoice
            </li>
          </ul>
          <div className="mt-6 flex gap-3">
            <Button variant="primary" onClick={() => openForm()}>Create items</Button>
            <Button variant="secondary" onClick={importItems}>
              Import items
            </Button>
          </div>
        </div>
        <Package className="hidden h-28 w-28 shrink-0 text-[var(--color-positive)] lg:block" aria-hidden="true" />
      </div>
      <ItemFormPanel open={showForm} initialKind={kind} parents={productsServices} onClose={() => setShowForm(false)} onSave={saveItem} />
      </>
    );
  }

  const typeLabel = (type: ProductOrService["type"]) => (type === "SERVICE" ? "Service" : type === "INVENTORY" ? "Inventory" : "Non-Inventory");
  // A sub-item is shown under its parent as "Parent:Child", the way QuickBooks names it.
  const displayName = (i: ProductOrService) => { const parent = i.parentId ? productsServices.find((p) => p.id === i.parentId) : undefined; return parent ? `${parent.name}:${i.name}` : i.name; };
  const vendorName = (id?: string) => vendors.find((v) => v.id === id)?.name ?? "";
  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? "";
  const cellText: Record<ItemColumnKey, (i: ProductOrService) => string> = {
    name: (i) => displayName(i), description: (i) => i.description ?? "", category: (i) => i.category ?? "Uncategorized", sku: (i) => i.sku ?? "",
    type: (i) => typeLabel(i.type), price: (i) => (i.salesPrice != null ? formatMoney(i.salesPrice) : ""), cost: (i) => (i.purchaseCost != null ? formatMoney(i.purchaseCost) : ""),
    taxable: (i) => (i.taxable ? "Yes" : "No"), income: (i) => accountName(i.incomeAccountId), expense: (i) => accountName(i.expenseAccountId), purchaseDescription: (i) => i.purchaseDescription ?? "", vendor: (i) => vendorName(i.preferredVendorId),
    quantity: (i) => (i.type === "INVENTORY" ? String(i.quantityOnHand ?? 0) : ""), reorderPoint: (i) => (i.reorderPoint != null ? String(i.reorderPoint) : ""), className: (i) => i.className ?? "", locationName: (i) => i.locationName ?? "", asset: (i) => accountName(i.inventoryAssetAccountId)
  };
  const sortValue = (i: ProductOrService, key: ItemColumnKey): string | number => (key === "price" ? i.salesPrice ?? -1 : key === "cost" ? i.purchaseCost ?? -1 : key === "quantity" ? i.quantityOnHand ?? -1 : key === "reorderPoint" ? i.reorderPoint ?? -1 : cellText[key](i).toLowerCase());
  const filtered = productsServices
    .filter((item) => (status === "all" ? true : status === "active" ? item.status === "ACTIVE" : item.status === "ARCHIVED"))
    .filter((item) => (typeFilter === "all" ? true : item.type === typeFilter))
    .filter((item) => (categoryFilter === "all" ? true : categoryFilter === "none" ? !item.category : item.category === categoryFilter || Boolean(item.category?.startsWith(`${categoryFilter}:`))))
    .filter((item) => {
      const q = search.trim().toLowerCase();
      return !q || [displayName(item), item.sku, item.category, item.description].some((v) => v?.toLowerCase().includes(q));
    })
    .sort((a, b) => {
      for (const sort of view.sorts) {
        const x = sortValue(a, sort.key), y = sortValue(b, sort.key);
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        if (c !== 0) return c * (sort.dir === "asc" ? 1 : -1);
      }
      return 0;
    })
    .sort((a, b) => (view.groupByCategory ? (a.category ?? "~").localeCompare(b.category ?? "~") : 0));
  const PAGE_SIZE = view.pageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const shown = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedItems = productsServices.filter((item) => selected.has(item.id));
  const allShownSelected = shown.length > 0 && shown.every((item) => selected.has(item.id));
  const visibleColumns = view.columns.filter((c) => c.on).map((c) => c.key);
  const listData = (): ListData => ({ title: "Products & services", columns: visibleColumns.map((k) => COLUMN_LABEL[k]), rows: filtered.map((i) => visibleColumns.map((k) => cellText[k](i))) });
  shownIds.current = shown.map((i) => i.id);
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const ROW_PAD = { roomy: "py-6", comfortable: "py-4", cozy: "py-2.5", compact: "py-1" }[view.rowHeight];
  const THUMB = view.rowHeight === "compact" ? "h-7 w-7" : view.rowHeight === "cozy" ? "h-9 w-9" : "h-12 w-12";

  // The audit log keeps ids; show account, vendor and parent names instead.
  const auditValue = (field: string, value: unknown): string => {
    if (value == null || value === "") return "(none)";
    if (field.endsWith("account")) return accountName(String(value)) || String(value);
    if (field === "Preferred vendor") return vendorName(String(value)) || String(value);
    if (field === "Parent item") return productsServices.find((p) => p.id === value)?.name ?? String(value);
    return typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
  };
  async function setStatus_(ids: string[], next: "ACTIVE" | "ARCHIVED") {
    try {
      for (const id of ids) await updateProductOrService(id, { status: next });
      setSelected(new Set());
      toast({ variant: "success", title: next === "ARCHIVED" ? "Made inactive" : "Made active" });
    } catch (err) {
      toast({ variant: "error", title: "Could not update the items", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function duplicate(item: ProductOrService) {
    try {
      await addProductOrService({ name: `${item.name} (copy)`, type: item.type, description: item.description, salesPrice: item.salesPrice, incomeAccountId: item.incomeAccountId, taxable: item.taxable, category: item.category, purchaseDescription: item.purchaseDescription, purchaseCost: item.purchaseCost, expenseAccountId: item.expenseAccountId, preferredVendorId: item.preferredVendorId, parentId: item.parentId, className: item.className, locationName: item.locationName, ...(item.type === "INVENTORY" ? { quantityOnHand: item.quantityOnHand ?? 0, reorderPoint: item.reorderPoint, inventoryAssetAccountId: item.inventoryAssetAccountId } : {}) });
      toast({ variant: "success", title: "Item duplicated", description: "The SKU is left blank so it stays unique." });
    } catch (err) {
      toast({ variant: "error", title: "Could not duplicate this item", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function deleteMany(ids: string[]) {
    const ok = await requestConfirmation({ title: ids.length === 1 ? "Delete this item?" : `Delete ${ids.length} items?`, message: "Items already used on an invoice keep their line text. This can't be undone. You can make an item inactive instead.", confirmLabel: "Yes", cancelLabel: "No", warning: true });
    if (!ok) return;
    for (const id of ids) await handleDelete(id);
    setSelected(new Set());
  }
  async function batchChangeAccounts(accounts: { incomeAccountId: string; expenseAccountId: string }, onProgress: (done: number) => void) {
    let done = 0;
    for (const item of selectedItems) {
      await updateProductOrService(item.id, { ...(accounts.incomeAccountId ? { incomeAccountId: accounts.incomeAccountId } : {}), ...(accounts.expenseAccountId ? { expenseAccountId: accounts.expenseAccountId } : {}) });
      onProgress(++done);
    }
    toast({ variant: "success", title: `Updated ${done} item${done === 1 ? "" : "s"}` });
    setShowBatch(false); setSelected(new Set());
  }
  async function saveEditedOrNew(input: CreateProductInput) {
    if (!editing) return saveItem(input);
    // Cleared optional fields are sent as null so they are removed, not left as they were.
    await updateProductOrService(editing.id, { ...input, description: input.description ?? null, salesPrice: input.salesPrice ?? null, reorderPoint: input.reorderPoint ?? null, parentId: input.parentId ?? null, className: input.className ?? null, locationName: input.locationName ?? null, sku: input.sku ?? null, category: input.category ?? null, purchaseDescription: input.purchaseDescription ?? null, purchaseCost: input.purchaseCost ?? null, expenseAccountId: input.expenseAccountId ?? null, preferredVendorId: input.preferredVendorId ?? null });
    toast({ variant: "success", title: "Item updated" });
  }
  // Quick edit: changes are held as drafts until Save; Cancel throws them away.
  const editing_ = quickEdit || view.inlineEditing;
  const draftOf = (item: ProductOrService, key: ItemColumnKey) => drafts[item.id]?.[key];
  const setDraft = (id: string, key: ItemColumnKey, value: string) => setDrafts((cur) => ({ ...cur, [id]: { ...cur[id], [key]: value } }));
  const dirty = Object.keys(drafts).length > 0;
  function cancelQuickEdit() { setDrafts({}); setQuickEdit(false); }
  async function saveQuickEdit() {
    const patches: Array<[string, UpdateProductInput]> = [];
    for (const [id, d] of Object.entries(drafts)) {
      const patch: UpdateProductInput = {};
      const num = (text: string) => (text.trim() === "" ? null : Number(text.replace(/[$,]/g, "")));
      if (d.description !== undefined) patch.description = d.description.trim() || null;
      if (d.category !== undefined) patch.category = d.category || null;
      if (d.sku !== undefined) patch.sku = d.sku.trim() || null;
      if (d.purchaseDescription !== undefined) patch.purchaseDescription = d.purchaseDescription.trim() || null;
      if (d.income) patch.incomeAccountId = d.income;
      if (d.expense !== undefined) patch.expenseAccountId = d.expense || null;
      if (d.price !== undefined) { const n = num(d.price); if (n !== null && !Number.isFinite(n)) return toast({ variant: "error", title: "Enter a valid price" }); patch.salesPrice = n; }
      if (d.cost !== undefined) { const n = num(d.cost); if (n !== null && !Number.isFinite(n)) return toast({ variant: "error", title: "Enter a valid cost" }); patch.purchaseCost = n; }
      if (Object.keys(patch).length) patches.push([id, patch]);
    }
    try {
      for (const [id, patch] of patches) await updateProductOrService(id, patch);
      toast({ variant: "success", title: patches.length ? `Saved ${patches.length} item${patches.length === 1 ? "" : "s"}` : "Nothing changed" });
      cancelQuickEdit();
    } catch (err) {
      toast({ variant: "error", title: "Could not save the changes", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function assignCategoryToSelected() {
    try {
      for (const item of selectedItems) await updateProductOrService(item.id, { category: assignCategory || null });
      toast({ variant: "success", title: `Category updated on ${selectedItems.length} item${selectedItems.length === 1 ? "" : "s"}` });
      setShowAssign(false); setAssignCategory(""); setSelected(new Set());
    } catch (err) {
      toast({ variant: "error", title: "Could not assign the category", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function makeNonInventory() {
    try {
      for (const item of selectedItems) if (item.type === "INVENTORY") await updateProductOrService(item.id, { type: "PRODUCT" });
      toast({ variant: "success", title: "Changed to non-inventory" });
      setSelected(new Set());
    } catch (err) {
      toast({ variant: "error", title: "Could not change the type", description: err instanceof Error ? err.message : undefined });
    }
  }
  const incomeOptions = accounts.filter((a) => a.status === "ACTIVE" && (a.category === "INCOME" || a.category === "OTHER_INCOME")).map((a) => ({ value: a.id, label: a.name }));
  const expenseOptions = accounts.filter((a) => a.status === "ACTIVE" && (a.category === "EXPENSE" || a.category === "OTHER_EXPENSE")).map((a) => ({ value: a.id, label: a.name }));
  const TH = "px-3 py-4 text-left text-sm font-semibold uppercase tracking-wide text-[var(--color-text-global)]";
  const TD = `px-3 ${ROW_PAD} align-middle text-sm text-[var(--color-text-primary)]`;
  const RIGHT = (k: ItemColumnKey) => (k === "price" || k === "cost" || k === "quantity" || k === "reorderPoint" ? " text-right" : k === "taxable" ? " text-center" : "");
  const updatedText = (() => { const minutes = Math.floor((Date.now() - updatedAt) / 60000); return minutes < 1 ? "Updated less than a minute ago" : `Updated ${minutes} minute${minutes === 1 ? "" : "s"} ago`; })();
  const filterControls: Record<string, React.ReactNode> = {
    search: (
      <div key="search" className="w-[380px]">
        <label className="mb-1 block text-sm text-[var(--color-text-primary)]" htmlFor="items-search">Search</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
          <input id="items-search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by name, SKU or category" className="h-[38px] w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] pl-9 pr-3 text-sm text-[var(--color-input-text)]" />
        </div>
      </div>
    ),
    type: (
      <div key="type" className="w-[200px]">
        <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Type</span>
        <FilterSelect label="Type" value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }}>
          <option value="all">All</option><option value="PRODUCT">Non-Inventory</option><option value="INVENTORY">Inventory</option><option value="SERVICE">Service</option>
        </FilterSelect>
      </div>
    ),
    status: (
      <div key="status" className="w-[200px]">
        <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Status</span>
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}>
          <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
        </FilterSelect>
      </div>
    ),
    category: (
      <div key="category" className="w-[220px]">
        <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Category</span>
        <FilterSelect label="Category" value={categoryFilter} onChange={(v) => { setCategoryFilter(v); setPage(1); }}>
          <option value="all">All</option><option value="none">Uncategorized</option>
          {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </FilterSelect>
      </div>
    )
  };
  const colSpan = visibleColumns.length + 3;
  let lastGroup: string | null = null;

  return (
    <>
      <PageBreadcrumb section="Sales &amp; Get Paid" title="Products &amp; Services" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Products &amp; services</h1>
        <div className="flex items-center gap-5">
          <DropdownMenu
            trigger={(p) => <button type="button" {...p} className="flex h-10 items-center gap-2 rounded border border-[#1f4437] px-4 text-base text-[#1f4437] dark:border-[var(--color-divider-tertiary)] dark:text-[var(--color-text-global)]">More <ChevronDown className="h-4 w-4" aria-hidden="true" /></button>}
            items={[{ label: "Manage categories", onSelect: () => router.push("/all-apps/sales-get-paid/categories") }, { label: "Run reports", onSelect: () => router.push("/report/builder?token=ITEM_PRICE&type=temp") }]}
          />
          <DropdownMenu
            trigger={(p) => <button type="button" {...p} className="flex h-10 items-center gap-2 rounded bg-[#2d5a4b] px-4 text-base text-white">New product/service <ChevronDown className="h-4 w-4" aria-hidden="true" /></button>}
            items={[{ label: "Service", onSelect: () => openForm("SERVICE") }, { label: "Non-inventory item", onSelect: () => openForm("NON_INVENTORY") }, { label: "Inventory item", onSelect: () => openForm("INVENTORY") }, { label: "Batch import", onSelect: importItems }, { label: "Adjust all quantities", onSelect: () => setBulkAdjustOpen(true) }, { label: "Import from sales channel", disabled: true, onSelect: () => undefined }]}
          />
        </div>
      </div>

      <p className="mb-2 text-right text-sm text-[var(--color-text-primary)]">{updatedText}</p>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {view.filters.filter((f) => f.on).map((f) => filterControls[f.key])}
        <button type="button" onClick={() => setShowCustomize(true)} className="flex h-[38px] items-center gap-2 px-2 text-base text-[var(--color-text-global)]"><Filter className="h-5 w-5" aria-hidden="true" />Filters</button>
        <div className="ml-auto flex flex-col items-end gap-3">
          <div className="flex items-center gap-4 text-[var(--color-text-global)]">
            {editing_ ? (
              <span className="flex items-center gap-3">
                <button type="button" onClick={cancelQuickEdit} className="h-9 rounded border border-[#1f4437] px-5 text-base text-[#1f4437] dark:border-[var(--color-divider-tertiary)] dark:text-[var(--color-text-global)]">Cancel</button>
                <Button variant="primary" disabled={!dirty} onClick={() => void saveQuickEdit()}>Save</Button>
              </span>
            ) : (
              <span className="group relative">
                <IconButton icon={Pencil} label="Make quick edits" size="sm" onClick={() => setQuickEdit(true)} />
                <span role="tooltip" className="pointer-events-none absolute right-0 top-full z-30 mt-3 hidden w-[300px] rounded-lg bg-[#262a2e] p-4 text-left text-white shadow-lg group-hover:block">
                  <span className="block text-base font-semibold">Make quick edits to your items</span>
                  <span className="mt-1 block text-sm">Update details like cost, description, SKU, accounts, and more across multiple items at once.</span>
                </span>
              </span>
            )}
            <IconButton icon={Maximize2} label="Full screen" size="sm" onClick={() => void document.documentElement.requestFullscreen?.()} />
            <IconButton icon={RefreshCw} label="Refresh" size="sm" onClick={() => void refreshList()} />
            <IconButton icon={Printer} label="Print" size="sm" disabled={filtered.length === 0} onClick={() => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.name))} />
            <IconButton icon={Download} label="Export" size="sm" disabled={filtered.length === 0} onClick={() => activeCompany && downloadItemsCsv(itemsToCsv(filtered, accountName, vendorName, productsServices), itemsExportFileName(activeCompany.label || activeCompany.name))} />
          </div>
          <div className="flex items-center gap-5 text-base">
            <Button variant="secondary" onClick={() => (selectedItems.length === 0 ? toast({ variant: "info", title: "Please select at least one product or service to change accounts for." }) : setShowBatch(true))}>Batch change accounts</Button>
            <button type="button" onClick={() => setShowCustomize(true)} className="flex items-center gap-2 text-[var(--color-text-global)]"><SlidersHorizontal className="h-5 w-5" aria-hidden="true" />Customize</button>
          </div>
        </div>
      </div>

      <BulkAdjustQuantitiesModal items={productsServices} open={bulkAdjustOpen} onClose={() => setBulkAdjustOpen(false)} onSave={async (changes) => { for (const c of changes) await adjustProductQuantity(c.id, c.quantity); await refreshItems(); toast({ variant: "success", title: `${changes.length} quantit${changes.length === 1 ? "y" : "ies"} updated` }); }} />
      <AdjustQuantityModal item={adjusting} onClose={() => setAdjusting(null)} onSave={async (q) => { if (!adjusting) return; await adjustProductQuantity(adjusting.id, q); await refreshItems(); toast({ variant: "success", title: "Quantity updated" }); }} />
      <ItemAuditLogModal item={auditFor} show={auditValue} onClose={() => setAuditFor(null)} />
      <ItemFormPanel open={showForm} initialKind={kind} item={editing} parents={productsServices} onClose={() => { setShowForm(false); setEditing(null); }} onSave={saveEditedOrNew} />
      <Modal open={showAssign} onClose={() => setShowAssign(false)} title="Assign category" size="sm">
        <Select label="Category" value={assignCategory} onChange={setAssignCategory} options={categories.map((c) => ({ value: c.name, label: c.name }))} placeholder="Select a category" allowCustomValue={false} menuInPortal onAddNew={() => setShowNewCategory(true)} addNewLabel="Add new" />
        <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={() => setShowAssign(false)}>Cancel</Button><Button variant="primary" disabled={!assignCategory} onClick={() => void assignCategoryToSelected()}>Apply</Button></div>
      </Modal>
      {showNewCategory ? <CategoryFormPanel categories={categories} onClose={() => setShowNewCategory(false)} onSave={async (name) => { const created = await addCategory(name); setAssignCategory(created.name); setShowNewCategory(false); }} /> : null}
      {showCustomize ? <ItemsCustomizePanel view={view} onChange={(next) => { setView(next); setPage(1); }} onClose={() => setShowCustomize(false)} /> : null}
      {/* RIGHTTOOL #184 Batch Change Products/Service Accounts */}
      {showBatch ? <BatchAccountsPanel count={selectedItems.length} incomeOptions={incomeOptions} expenseOptions={expenseOptions} onClose={() => setShowBatch(false)} onRun={batchChangeAccounts} /> : null}

      <div className="relative">
      {selectedItems.length > 0 ? (
        <div className="absolute bottom-full left-0 z-20 mb-2 flex items-center gap-4 rounded-lg bg-[#262a2e] px-6 py-4 text-white shadow-lg">
          <span className="text-base">{selectedItems.length} item{selectedItems.length === 1 ? "" : "s"} selected</span>
          {[
            { label: selectedItems.every((i) => i.status === "ARCHIVED") ? "Make active" : "Make inactive", run: () => void setStatus_(selectedItems.map((i) => i.id), selectedItems.every((i) => i.status === "ARCHIVED") ? "ACTIVE" : "ARCHIVED") },
            // RIGHTTOOL #265 Batch Edit Items/Categories/Cost Groups
            { label: "Assign category", run: () => setShowAssign(true) },
            ...(selectedItems.some((i) => i.type === "INVENTORY") ? [{ label: "Make non-inventory", run: () => void makeNonInventory() }] : []),
            { label: "Add to sales order", run: () => undefined, disabled: true },
            { label: "Delete", run: () => void deleteMany(selectedItems.map((i) => i.id)) }
          ].map((a) => (
            <button key={a.label} type="button" disabled={a.disabled} title={a.disabled ? "Sales orders aren't available yet" : undefined} onClick={a.run} className="rounded border border-white px-4 py-1.5 text-base hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50">{a.label}</button>
          ))}
          <button type="button" aria-label="Clear selection" onClick={() => setSelected(new Set())}><X className="h-6 w-6" aria-hidden="true" /></button>
          <span className="absolute -bottom-2 left-6 h-4 w-4 rotate-45 bg-[#262a2e]" aria-hidden="true" />
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse">
          <thead className="border-b-2 border-[var(--color-divider-tertiary)]">
            <tr>
              <th className="w-10 px-3 py-4"><Checkbox aria-label="Select all items" checked={allShownSelected} indeterminate={!allShownSelected && shown.some((i) => selected.has(i.id))} onChange={(e) => setSelected((cur) => { const next = new Set(cur); for (const i of shown) { if (e.target.checked) next.add(i.id); else next.delete(i.id); } return next; })} /></th>
              {visibleColumns.map((key) => {
                const sort = view.sorts.find((s) => s.key === key);
                return (
                  <th key={key} className={`${TH}${RIGHT(key)}`}>
                    <button type="button" onClick={() => setView({ ...view, sorts: [{ key, dir: sort?.dir === "asc" && view.sorts.length === 1 ? "desc" : "asc" }] })} className="inline-flex items-center gap-2 font-semibold uppercase">
                      {key === "description" ? "Sales descri..." : COLUMN_LABEL[key]}{sort ? <span aria-hidden="true">{sort.dir === "asc" ? "↑" : "↓"}</span> : null}
                    </button>
                  </th>
                );
              })}
              <th className={`${TH} sticky right-0 bg-[var(--color-container-background-primary)] text-right shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.15)]`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={colSpan} className="px-3 py-10 text-center text-sm text-[var(--color-text-disabled)]">No items match.</td></tr>
            ) : shown.map((item, index) => {
              const group = view.groupByCategory ? item.category ?? "Uncategorized" : null;
              const showGroup = group !== null && group !== lastGroup;
              lastGroup = group;
              return (
                <Fragment key={item.id}>
                  {showGroup ? <tr className="bg-[var(--color-container-background-accent)]"><td colSpan={colSpan} className="px-3 py-2 text-sm font-semibold text-[var(--color-text-global)]">{group}</td></tr> : null}
                  <tr className={`border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)] ${view.alternate && index % 2 === 1 ? "bg-[var(--color-container-background-accent)]" : ""}`}>
                    <td className="px-3"><Checkbox aria-label={`Select ${item.name}`} checked={selected.has(item.id)} onMouseDown={keepShiftClick} onChange={(e) => tickItem(item.id, e.target.checked, e)} /></td>
                    {visibleColumns.map((key) => {
                      const editable = editing_ && ["description", "category", "sku", "price", "cost", "purchaseDescription", "income", "expense"].includes(key);
                      if (key === "taxable") return <td key={key} className={`${TD} text-center`}><input type="checkbox" aria-label={`${item.name} is taxable`} checked={Boolean(item.taxable)} onChange={(event) => void handleTaxable(item.id, event.target.checked)} className="h-4 w-4 accent-[var(--color-positive)]" /></td>;
                      const thumb = key === "name" ? <span className={`flex ${THUMB} shrink-0 items-center justify-center rounded border border-[var(--color-divider-tertiary)] text-[var(--color-icon-secondary)]`}><ImageIcon className="h-1/2 w-1/2" aria-hidden="true" /></span> : null;
                      if (editable) {
                        const box = "h-10 w-full min-w-[110px] rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 text-sm text-[var(--color-input-text)]";
                        const base: Record<string, string> = { description: item.description ?? "", category: item.category ?? "", sku: item.sku ?? "", price: item.salesPrice != null ? String(item.salesPrice) : "", cost: item.purchaseCost != null ? String(item.purchaseCost) : "", purchaseDescription: item.purchaseDescription ?? "", income: item.incomeAccountId ?? "", expense: item.expenseAccountId ?? "" };
                        const value = draftOf(item, key) ?? base[key];
                        if (key === "category" || key === "income" || key === "expense") {
                          const opts = key === "category" ? categories.map((c) => ({ value: c.name, label: c.name })) : key === "income" ? incomeOptions : expenseOptions;
                          return <td key={key} className={TD}><select aria-label={`${COLUMN_LABEL[key]} of ${item.name}`} value={value} onChange={(e) => setDraft(item.id, key, e.target.value)} className={box}>{key === "category" ? <option value="">Uncategorized</option> : key === "expense" ? <option value="">None</option> : null}{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></td>;
                        }
                        return <td key={key} className={`${TD}${RIGHT(key)}`}><input value={value} aria-label={`${COLUMN_LABEL[key]} of ${item.name}`} onChange={(e) => setDraft(item.id, key, e.target.value)} className={`${box}${key === "price" || key === "cost" ? " text-right" : ""}`} /></td>;
                      }
                      if (key === "name") {
                        return (
                          <td key={key} className={TD}>
                            <button type="button" onClick={() => { setEditing(item); setShowForm(true); }} className="flex items-center gap-3 text-left text-[var(--color-link-action)] hover:underline">
                              {thumb}{displayName(item)}{item.status === "ARCHIVED" ? <span className="rounded bg-[var(--color-container-background-accent)] px-1.5 text-xs text-[var(--color-text-primary)]">Inactive</span> : null}
                            </button>
                          </td>
                        );
                      }
                      return <td key={key} className={`${TD}${RIGHT(key)}${key === "description" || key === "purchaseDescription" ? " max-w-[180px] truncate" : ""}`}>{cellText[key](item)}</td>;
                    })}
                    <td className={`${TD} sticky right-0 bg-[var(--color-container-background-primary)] text-right shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.15)]`}>
                      <span className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => { setEditing(item); setShowForm(true); }} className="text-[var(--color-link-action)] hover:underline">Edit</button>
                        <DropdownMenu
                          trigger={(p) => <button type="button" aria-label={`More actions for ${item.name}`} {...p} className="border-l border-[var(--color-divider-tertiary)] pl-2 text-[var(--color-text-global)]"><ChevronDown className="h-4 w-4" aria-hidden="true" /></button>}
                          items={[
                            { label: "Run report", onSelect: () => router.push(`/report/builder?token=ITEM_SALES&type=temp&item=${item.id}`) },
                            ...(item.type === "INVENTORY" ? [{ label: "Adjust quantity", onSelect: () => setAdjusting(item) }] : []),
                            { label: "Duplicate", onSelect: () => void duplicate(item) },
                            { label: "View audit log", onSelect: () => setAuditFor(item) },
                            { label: item.status === "ARCHIVED" ? "Make active" : "Make inactive", onSelect: () => void setStatus_([item.id], item.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED") },
                            { label: "Delete", onSelect: () => void deleteMany([item.id]) }
                          ]}
                        />
                      </span>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      </div>
      <div className="mt-4 flex items-center justify-end gap-6 text-sm text-[var(--color-text-primary)]">
        <span>{filtered.length === 0 ? "0 items" : `${(currentPage - 1) * PAGE_SIZE + 1} - ${(currentPage - 1) * PAGE_SIZE + shown.length} of ${filtered.length} items`}</span>
        <span className="flex items-center gap-3">
          <button type="button" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="disabled:text-[var(--color-text-disabled)]"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
          Page {currentPage} of {pageCount}
          <button type="button" aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} className="disabled:text-[var(--color-text-disabled)]"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
        </span>
      </div>
    </>
  );
}
