"use client";

import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Download, Filter, Image as ImageIcon, Package, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { FilterSelect } from "@/components/ui/filter-select";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { ManageCategoriesModal } from "@/components/sales/manage-categories-modal";
import { useProductCategories } from "@/lib/hooks/use-product-categories";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";
import type { CreateProductInput, ProductOrService } from "@/lib/services/products-services-service";
import { useCompany } from "@/lib/company/company-provider";
import { ItemFormPanel, type ItemKind } from "@/components/sales/item-form-panel";
import { useSalesData } from "@/components/sales/use-sales-data";

const PAGE_SIZE = 50;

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
  const { categories, refresh: refreshCategories } = useProductCategories();
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => { void getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([])); }, []);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ProductOrService | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [status, setStatus] = useState("active");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBatch, setShowBatch] = useState(false);
  const [batchIncome, setBatchIncome] = useState("");
  const [batchExpense, setBatchExpense] = useState("");
  const [showCategories, setShowCategories] = useState(false);
  const [kind, setKind] = useState<ItemKind>("SERVICE");
  // QBO's address (/items?jobId=sales-payments&itemId=new&itemType=SERVICE) and "Add product or service" open the form straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== "1" && params.get("itemId") !== "new") return;
    setKind(params.get("itemType") === "NON_INVENTORY" || params.get("type") === "product" ? "NON_INVENTORY" : "SERVICE");
    setShowForm(true);
  }, []);
  const openForm = (next: ItemKind = "SERVICE") => { setKind(next); setShowForm(true); };
  const importItems = () => router.push("/create-items");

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
      <ItemFormPanel open={showForm} initialKind={kind} onClose={() => setShowForm(false)} onSave={saveItem} />
      </>
    );
  }

  const filtered = productsServices
    .filter((item) => (status === "all" ? true : status === "active" ? item.status === "ACTIVE" : item.status === "ARCHIVED"))
    .filter((item) => (typeFilter === "all" ? true : item.type === typeFilter))
    .filter((item) => (categoryFilter === "all" ? true : categoryFilter === "none" ? !item.category : item.category === categoryFilter || Boolean(item.category?.startsWith(`${categoryFilter}:`))))
    .filter((item) => {
      const q = search.trim().toLowerCase();
      return !q || [item.name, item.sku, item.category, item.description].some((v) => v?.toLowerCase().includes(q));
    })
    .sort((a, b) => a.name.localeCompare(b.name) * (sortAsc ? 1 : -1));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const shown = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedItems = productsServices.filter((item) => selected.has(item.id));
  const allShownSelected = shown.length > 0 && shown.every((item) => selected.has(item.id));
  const itemCounts = new Map<string, number>();
  for (const item of productsServices) if (item.category) itemCounts.set(item.category, (itemCounts.get(item.category) ?? 0) + 1);
  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? "";
  const listData = (): ListData => ({
    title: "Products & services",
    columns: ["Name", "Sales description", "Category", "SKU", "Type", "Price", "Cost"],
    rows: filtered.map((i) => [i.name, i.description ?? "", i.category ?? "Uncategorized", i.sku ?? "", i.type === "SERVICE" ? "Service" : "Non-inventory", i.salesPrice != null ? formatMoney(i.salesPrice) : "", i.purchaseCost != null ? formatMoney(i.purchaseCost) : ""])
  });
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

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
      await addProductOrService({ name: `${item.name} (copy)`, type: item.type, description: item.description, salesPrice: item.salesPrice, incomeAccountId: item.incomeAccountId, taxable: item.taxable, category: item.category, purchaseDescription: item.purchaseDescription, purchaseCost: item.purchaseCost, expenseAccountId: item.expenseAccountId, preferredVendorId: item.preferredVendorId });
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
  async function batchChangeAccounts() {
    if (!batchIncome && !batchExpense) return;
    try {
      for (const item of selectedItems) await updateProductOrService(item.id, { ...(batchIncome ? { incomeAccountId: batchIncome } : {}), ...(batchExpense ? { expenseAccountId: batchExpense } : {}) });
      toast({ variant: "success", title: `Updated ${selectedItems.length} item${selectedItems.length === 1 ? "" : "s"}` });
      setShowBatch(false); setSelected(new Set()); setBatchIncome(""); setBatchExpense("");
    } catch (err) {
      toast({ variant: "error", title: "Could not change the accounts", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function saveEditedOrNew(input: CreateProductInput) {
    if (!editing) return saveItem(input);
    // Cleared optional fields are sent as null so they are removed, not left as they were.
    await updateProductOrService(editing.id, { ...input, sku: input.sku ?? null, category: input.category ?? null, purchaseDescription: input.purchaseDescription ?? null, purchaseCost: input.purchaseCost ?? null, expenseAccountId: input.expenseAccountId ?? null, preferredVendorId: input.preferredVendorId ?? null });
    toast({ variant: "success", title: "Item updated" });
  }
  const incomeOptions = accounts.filter((a) => a.status === "ACTIVE" && (a.category === "INCOME" || a.category === "OTHER_INCOME")).map((a) => ({ value: a.id, label: a.name }));
  const expenseOptions = accounts.filter((a) => a.status === "ACTIVE" && (a.category === "EXPENSE" || a.category === "OTHER_EXPENSE")).map((a) => ({ value: a.id, label: a.name }));
  const TH = "px-3 py-3 text-left text-sm font-semibold uppercase tracking-wide text-[var(--color-text-global)]";
  const TD = "px-3 py-4 align-middle text-sm text-[var(--color-text-primary)]";

  return (
    <>
      <PageBreadcrumb section="Sales &amp; Get Paid" title="Products &amp; Services" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Products &amp; services</h1>
        <div className="flex items-center gap-3">
          <DropdownMenu
            trigger={(p) => <Button variant="secondary" {...p}>More <ChevronDown className="ml-1 inline h-4 w-4" aria-hidden="true" /></Button>}
            items={[{ label: "Import items", onSelect: importItems }, { label: "Manage categories", onSelect: () => setShowCategories(true) }, { label: "Export to CSV", onSelect: () => downloadCsv(listData(), "products-and-services") }]}
          />
          <DropdownMenu
            trigger={(p) => <Button variant="primary" {...p}>New product/service <ChevronDown className="ml-1 inline h-4 w-4" aria-hidden="true" /></Button>}
            items={[{ label: "Service", onSelect: () => openForm("SERVICE") }, { label: "Non-inventory", onSelect: () => openForm("NON_INVENTORY") }]}
          />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-[300px]">
          <label className="mb-1 block text-sm text-[var(--color-text-primary)]" htmlFor="items-search">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
            <input id="items-search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by name, SKU or category" className="h-[38px] w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] pl-9 pr-3 text-sm text-[var(--color-input-text)]" />
          </div>
        </div>
        <div className="w-[160px]">
          <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Type</span>
          <FilterSelect label="Type" value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }}>
            <option value="all">All</option><option value="SERVICE">Service</option><option value="PRODUCT">Non-inventory</option>
          </FilterSelect>
        </div>
        <div className="w-[160px]">
          <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Status</span>
          <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}>
            <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
          </FilterSelect>
        </div>
        <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className="flex h-[38px] items-center gap-2 px-2 text-sm text-[var(--color-text-global)]"><Filter className="h-5 w-5" aria-hidden="true" />Filters</button>
        {showFilters ? (
          <div className="w-[220px]">
            <span className="mb-1 block text-sm text-[var(--color-text-primary)]">Category</span>
            <FilterSelect label="Category" value={categoryFilter} onChange={(v) => { setCategoryFilter(v); setPage(1); }}>
              <option value="all">All</option><option value="none">Uncategorized</option>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </FilterSelect>
          </div>
        ) : null}
        <div className="ml-auto flex items-center gap-4 text-sm">
          <button type="button" disabled={selectedItems.length === 0} onClick={() => setShowBatch(true)} className="text-[var(--color-link-action)] hover:underline disabled:cursor-not-allowed disabled:text-[var(--color-text-disabled)] disabled:no-underline">Batch change accounts</button>
          {selectedItems.length > 0 ? (
            <DropdownMenu
              trigger={(p) => <Button variant="secondary" {...p}>Batch actions <ChevronDown className="ml-1 inline h-4 w-4" aria-hidden="true" /></Button>}
              items={[{ label: "Make inactive", onSelect: () => void setStatus_(selectedItems.map((i) => i.id), "ARCHIVED") }, { label: "Make active", onSelect: () => void setStatus_(selectedItems.map((i) => i.id), "ACTIVE") }, { label: "Delete", onSelect: () => void deleteMany(selectedItems.map((i) => i.id)) }]}
            />
          ) : null}
          <IconButton icon={Printer} label="Print" size="sm" disabled={filtered.length === 0} onClick={() => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.name))} />
          <IconButton icon={Download} label="Export" size="sm" disabled={filtered.length === 0} onClick={() => downloadCsv(listData(), "products-and-services")} />
        </div>
      </div>

      <ItemFormPanel open={showForm} initialKind={kind} item={editing} onClose={() => { setShowForm(false); setEditing(null); }} onSave={saveEditedOrNew} />
      <ManageCategoriesModal open={showCategories} categories={categories} itemCounts={itemCounts} onClose={() => setShowCategories(false)} onChanged={async () => { await refreshCategories(); await refreshItems(); }} />
      <Modal open={showBatch} onClose={() => setShowBatch(false)} title="Batch change accounts" size="sm">
        <p className="mb-4 text-sm text-[var(--color-text-primary)]">Change the accounts on {selectedItems.length} selected item{selectedItems.length === 1 ? "" : "s"}. Leave a field empty to keep what each item has.</p>
        <div className="space-y-4">
          <Select label="Income account" value={batchIncome} onChange={setBatchIncome} options={incomeOptions} placeholder="Keep current" allowCustomValue={false} menuInPortal />
          <Select label="Expense account" value={batchExpense} onChange={setBatchExpense} options={expenseOptions} placeholder="Keep current" allowCustomValue={false} menuInPortal />
        </div>
        <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={() => setShowBatch(false)}>Cancel</Button><Button variant="primary" disabled={!batchIncome && !batchExpense} onClick={() => void batchChangeAccounts()}>Apply</Button></div>
      </Modal>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse">
          <thead className="border-b-2 border-[var(--color-divider-tertiary)]">
            <tr>
              <th className="w-10 px-3 py-3"><Checkbox aria-label="Select all items" checked={allShownSelected} indeterminate={!allShownSelected && shown.some((i) => selected.has(i.id))} onChange={(e) => setSelected((cur) => { const next = new Set(cur); for (const i of shown) { if (e.target.checked) next.add(i.id); else next.delete(i.id); } return next; })} /></th>
              <th className={TH}><button type="button" onClick={() => setSortAsc((v) => !v)} className="flex items-center gap-1 font-semibold uppercase">Name {sortAsc ? <ArrowUp className="h-4 w-4" aria-hidden="true" /> : <ArrowDown className="h-4 w-4" aria-hidden="true" />}</button></th>
              <th className={TH}>Sales descri...</th>
              <th className={TH}>Category</th>
              <th className={TH}>SKU</th>
              <th className={TH}>Type</th>
              <th className={`${TH} text-right`}>Price</th>
              <th className={`${TH} text-right`}>Cost</th>
              <th className={`${TH} text-center`}>Taxable</th>
              <th className={`${TH} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={10} className="px-3 py-10 text-center text-sm text-[var(--color-text-disabled)]">No items match.</td></tr>
            ) : shown.map((item) => (
              <tr key={item.id} className="border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                <td className="px-3"><Checkbox aria-label={`Select ${item.name}`} checked={selected.has(item.id)} onChange={() => toggle(item.id)} /></td>
                <td className={TD}>
                  <button type="button" onClick={() => { setEditing(item); setShowForm(true); }} className="flex items-center gap-3 text-left text-[var(--color-link-action)] hover:underline">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-[var(--color-divider-tertiary)] text-[var(--color-icon-secondary)]"><ImageIcon className="h-6 w-6" aria-hidden="true" /></span>
                    {item.name}{item.status === "ARCHIVED" ? <span className="rounded bg-[var(--color-container-background-accent)] px-1.5 text-xs text-[var(--color-text-primary)]">Inactive</span> : null}
                  </button>
                </td>
                <td className={`${TD} max-w-[180px] truncate`}>{item.description ?? ""}</td>
                <td className={TD}>{item.category ?? "Uncategorized"}</td>
                <td className={TD}>{item.sku ?? ""}</td>
                <td className={TD}>{item.type === "SERVICE" ? "Service" : "Non-inventory"}</td>
                <td className={`${TD} text-right`}>{item.salesPrice != null ? formatMoney(item.salesPrice) : ""}</td>
                <td className={`${TD} text-right`} title={accountName(item.expenseAccountId)}>{item.purchaseCost != null ? formatMoney(item.purchaseCost) : ""}</td>
                <td className={`${TD} text-center`}><input type="checkbox" aria-label={`${item.name} is taxable`} checked={Boolean(item.taxable)} onChange={(event) => void handleTaxable(item.id, event.target.checked)} className="h-4 w-4 accent-[var(--color-positive)]" /></td>
                <td className={`${TD} text-right`}>
                  <span className="inline-flex items-center gap-2">
                    <button type="button" onClick={() => { setEditing(item); setShowForm(true); }} className="text-[var(--color-link-action)] hover:underline">Edit</button>
                    <DropdownMenu
                      trigger={(p) => <button type="button" aria-label={`More actions for ${item.name}`} {...p} className="border-l border-[var(--color-divider-tertiary)] pl-2 text-[var(--color-text-global)]"><ChevronDown className="h-4 w-4" aria-hidden="true" /></button>}
                      items={[
                        { label: item.status === "ARCHIVED" ? "Make active" : "Make inactive", onSelect: () => void setStatus_([item.id], item.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED") },
                        { label: "Duplicate", onSelect: () => void duplicate(item) },
                        { label: "Delete", onSelect: () => void deleteMany([item.id]) }
                      ]}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
