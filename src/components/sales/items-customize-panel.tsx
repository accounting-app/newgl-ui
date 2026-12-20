"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, GripVertical, Plus, Trash2, X } from "lucide-react";
import { Select } from "@/components/ui/select";

export type ItemColumnKey = "name" | "description" | "category" | "sku" | "type" | "price" | "cost" | "taxable" | "income" | "expense" | "purchaseDescription" | "vendor" | "quantity" | "reorderPoint" | "className" | "locationName" | "asset";
export type ItemFilterKey = "search" | "type" | "status" | "category";
export type RowHeight = "roomy" | "comfortable" | "cozy" | "compact";
export type ItemsView = {
  sorts: { key: ItemColumnKey; dir: "asc" | "desc" }[];
  pageSize: number;
  rowHeight: RowHeight;
  alternate: boolean;
  columns: { key: ItemColumnKey; on: boolean }[];
  filters: { key: ItemFilterKey; on: boolean }[];
  inlineEditing: boolean;
  groupByCategory: boolean;
};

export const COLUMN_LABEL: Record<ItemColumnKey, string> = {
  name: "Name", description: "Sales Description", category: "Category", sku: "SKU", type: "Type", price: "Price", cost: "Cost", taxable: "Taxable",
  income: "Income Account", expense: "Expense Account", purchaseDescription: "Purchase Description", vendor: "Preferred Vendor",
  quantity: "Qty on hand", reorderPoint: "Reorder point", className: "Class", locationName: "Location", asset: "Inventory Asset Account"
};
const FILTER_LABEL: Record<ItemFilterKey, string> = { search: "Search", type: "Type", status: "Status", category: "Category" };

export const DEFAULT_ITEMS_VIEW: ItemsView = {
  sorts: [{ key: "name", dir: "asc" }],
  pageSize: 50,
  rowHeight: "comfortable",
  alternate: false,
  columns: (["name", "description", "category", "sku", "type", "price", "cost", "taxable", "income", "expense", "purchaseDescription", "vendor", "quantity", "reorderPoint", "className", "locationName", "asset"] as ItemColumnKey[]).map((key) => ({ key, on: ["name", "description", "category", "sku", "type", "price", "cost", "taxable"].includes(key) })),
  filters: (["search", "type", "status", "category"] as ItemFilterKey[]).map((key) => ({ key, on: true })),
  inlineEditing: false,
  groupByCategory: false
};

/** Fills in anything a saved view is missing (a column added later, for instance). */
export function normalizeView(saved: Partial<ItemsView> | null | undefined): ItemsView {
  const base = DEFAULT_ITEMS_VIEW;
  const merge = <K extends string>(list: { key: K; on: boolean }[] | undefined, defaults: { key: K; on: boolean }[]) => {
    const kept = (list ?? []).filter((entry) => defaults.some((d) => d.key === entry.key));
    return [...kept, ...defaults.filter((d) => !kept.some((entry) => entry.key === d.key))];
  };
  return { ...base, ...saved, sorts: saved?.sorts?.length ? saved.sorts : base.sorts, columns: merge(saved?.columns, base.columns), filters: merge(saved?.filters, base.filters) };
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="border-b border-[var(--color-divider-tertiary)] py-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex items-center gap-3 text-base font-semibold text-[var(--color-text-global)]">
        {open ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
        {title}
      </button>
      {open ? <div className="mt-5 pl-7">{children}</div> : null}
    </section>
  );
}

/** A checkbox list whose rows can be dragged to change their order. */
function OrderedChecks<K extends string>({ hint, items, label, onChange }: { hint: string; items: { key: K; on: boolean }[]; label: (key: K) => string; onChange: (next: { key: K; on: boolean }[]) => void }) {
  const [dragging, setDragging] = useState<number | null>(null);
  function drop(target: number) {
    if (dragging == null || dragging === target) return;
    const next = [...items];
    const [moved] = next.splice(dragging, 1);
    next.splice(target, 0, moved);
    onChange(next);
    setDragging(null);
  }
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">{hint}</p>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={item.key} draggable onDragStart={() => setDragging(index)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(index)} className="flex items-center gap-3 py-1">
            <GripVertical className="h-5 w-5 cursor-grab text-[var(--color-icon-secondary)]" aria-hidden="true" />
            <label className="flex cursor-pointer items-center gap-3 text-base text-[var(--color-text-global)]">
              <input type="checkbox" checked={item.on} onChange={(e) => onChange(items.map((entry) => (entry.key === item.key ? { ...entry, on: e.target.checked } : entry)))} className="h-5 w-5 accent-[#2d6b5a]" />
              {label(item.key)}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SORTABLE: ItemColumnKey[] = ["name", "description", "category", "sku", "type", "price", "cost", "income", "expense", "purchaseDescription", "vendor"];

/** QuickBooks' "Customize" side panel for the Products & services list: Sort, Rows, Columns, Filters, inline editing and grouping. */
export function ItemsCustomizePanel({ view, onChange, onClose }: { view: ItemsView; onChange: (next: ItemsView) => void; onClose: () => void }) {
  const set = (patch: Partial<ItemsView>) => onChange({ ...view, ...patch });
  const sortOptions = SORTABLE.map((key) => ({ value: key, label: COLUMN_LABEL[key] }));
  const unusedSort = SORTABLE.find((key) => !view.sorts.some((s) => s.key === key));
  return (
    <div className="fixed inset-0 z-50 flex">
      <button type="button" aria-label="Close" onClick={onClose} className="h-full flex-1 bg-black/40" />
      <aside className="flex h-screen w-[1160px] max-w-full flex-col bg-[var(--color-container-background-primary)] text-[var(--color-text-primary)] shadow-2xl">
        <header className="relative flex items-center justify-center px-6 py-5 shadow-sm">
          <h2 className="text-xl text-[var(--color-text-global)]">Customize</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-global)]"><X className="h-6 w-6" aria-hidden="true" /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 pb-8">
          <Group title="Sort">
            <div className="space-y-4">
              {view.sorts.map((sort, index) => (
                <div key={index} className="flex w-[430px] items-start gap-3 rounded border border-[var(--color-divider-tertiary)] p-4 shadow-sm">
                  <GripVertical className="mt-12 h-5 w-5 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                  <div className="flex-1 space-y-4">
                    <Select label="Sort by" value={sort.key} onChange={(v) => set({ sorts: view.sorts.map((s, i) => (i === index ? { ...s, key: v as ItemColumnKey } : s)) })} options={sortOptions} placeholder="" allowCustomValue={false} showCheckmark menuInPortal />
                    <Select value={sort.dir} onChange={(v) => set({ sorts: view.sorts.map((s, i) => (i === index ? { ...s, dir: v as "asc" | "desc" } : s)) })} options={[{ value: "asc", label: "Ascending" }, { value: "desc", label: "Descending" }]} placeholder="" allowCustomValue={false} showCheckmark menuInPortal />
                  </div>
                  <button type="button" aria-label="Remove sort" disabled={view.sorts.length === 1} onClick={() => set({ sorts: view.sorts.filter((_, i) => i !== index) })} className="mt-8 text-[var(--color-icon-secondary)] disabled:opacity-40"><Trash2 className="h-5 w-5" aria-hidden="true" /></button>
                </div>
              ))}
              <button type="button" disabled={!unusedSort} onClick={() => unusedSort && set({ sorts: [...view.sorts, { key: unusedSort, dir: "asc" }] })} className="flex items-center gap-2 text-base text-[var(--color-link-action)] disabled:text-[var(--color-text-disabled)]"><Plus className="h-4 w-4" aria-hidden="true" />Add sort</button>
            </div>
          </Group>
          <Group title="Rows">
            <div className="w-[260px] space-y-5">
              <Select label="Rows per page" value={String(view.pageSize)} onChange={(v) => set({ pageSize: Number(v) })} options={[5, 20, 50, 100, 150].map((n) => ({ value: String(n), label: String(n) }))} placeholder="" allowCustomValue={false} showCheckmark menuInPortal />
              <div>
                <Select label="Row height" value={view.rowHeight} onChange={(v) => set({ rowHeight: v as RowHeight })} options={[{ value: "roomy", label: "Roomy" }, { value: "comfortable", label: "Comfortable" }, { value: "cozy", label: "Cozy" }, { value: "compact", label: "Compact" }]} placeholder="" allowCustomValue={false} showCheckmark menuInPortal />
                <label className="mt-3 flex items-center gap-3 text-base text-[var(--color-text-global)]"><input type="checkbox" checked={view.alternate} onChange={(e) => set({ alternate: e.target.checked })} className="h-5 w-5 accent-[#2d6b5a]" />Alternate row color</label>
              </div>
            </div>
          </Group>
          <Group title="Columns"><OrderedChecks hint="Drag to change the order of columns" items={view.columns} label={(k) => COLUMN_LABEL[k]} onChange={(columns) => set({ columns })} /></Group>
          <Group title="Filters"><OrderedChecks hint="Drag to change the order of filters" items={view.filters} label={(k) => FILTER_LABEL[k]} onChange={(filters) => set({ filters })} /></Group>
          <div className="mt-6 space-y-3 text-base text-[var(--color-text-global)]">
            <label className="flex items-center gap-3"><input type="checkbox" checked={view.inlineEditing} onChange={(e) => set({ inlineEditing: e.target.checked })} className="h-5 w-5 accent-[#2d6b5a]" />Enable inline editing</label>
            <label className="flex items-center gap-3"><input type="checkbox" checked={view.groupByCategory} onChange={(e) => set({ groupByCategory: e.target.checked })} className="h-5 w-5 accent-[#2d6b5a]" />Group by category</label>
          </div>
        </div>
      </aside>
    </div>
  );
}
