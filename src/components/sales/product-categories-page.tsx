"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Settings, X } from "lucide-react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { CategoryFormPanel } from "@/components/sales/category-form-panel";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { useProductCategories } from "@/lib/hooks/use-product-categories";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { createProductCategory, deleteProductCategory, renameProductCategory, type ProductCategory } from "@/lib/services/product-categories-service";

type RowHeight = "compact" | "cozy" | "comfortable" | "roomy";
type CategoriesView = { rowHeight: RowHeight; pageSize: number; zebra: boolean };
const DEFAULT_VIEW: CategoriesView = { rowHeight: "comfortable", pageSize: 100, zebra: false };
const ROW_PAD: Record<RowHeight, string> = { compact: "py-1.5", cozy: "py-3", comfortable: "py-5", roomy: "py-7" };
const PAGE_SIZES = [5, 20, 50, 100, 150];

/** QuickBooks' "Manage product categories": list, create, update and remove categories, with the row settings gear. */
export function ProductCategoriesPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { categories, refresh } = useProductCategories();
  const [view, setView] = usePersistedJSON<CategoriesView>(activeCompany ? companyScopedKey(activeCompany.name, "categories-view") : "newgl:phase1:pending:categories-view", DEFAULT_VIEW);
  const [panel, setPanel] = useState<"new" | ProductCategory | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [page, setPage] = useState(1);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showSettings) return;
    const onDown = (event: MouseEvent) => { if (!settingsRef.current?.contains(event.target as Node)) setShowSettings(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [showSettings]);

  const pages = Math.max(1, Math.ceil(categories.length / view.pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * view.pageSize;
  const rows = categories.slice(start, start + view.pageSize);

  async function remove(category: ProductCategory) {
    const ok = await requestConfirmation({ title: "Are you sure you want to remove this category?", message: "All products that belong to this category will no longer be categorized, and any subcategory under this category will be re-assigned to the parent category of this category.", confirmLabel: "Yes", cancelLabel: "No" });
    if (!ok) return;
    try {
      await deleteProductCategory(category.id);
      await refresh();
      toast({ variant: "success", title: "Category removed" });
    } catch (err) {
      toast({ variant: "error", title: "Could not remove this category", description: err instanceof Error ? err.message : undefined });
    }
  }

  return (
    <>
      <Link href="/all-apps/sales-get-paid/products-services" className="mb-1 inline-flex items-center gap-1 text-base text-[var(--color-text-primary)] hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden="true" />Back to Product &amp; Services</Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Manage product categories</h1>
        <Button variant="primary" onClick={() => setPanel("new")}>New category</Button>
      </div>
      <div className="relative mb-3 flex justify-end" ref={settingsRef}>
        <button type="button" aria-label="Table settings" onClick={() => setShowSettings((v) => !v)} className="rounded p-2 text-[var(--color-text-global)] hover:bg-[var(--color-table-row-hover)]"><Settings className="h-6 w-6" aria-hidden="true" /></button>
        {showSettings ? (
          <div role="dialog" aria-label="Table settings" className="absolute right-0 top-11 z-30 w-[300px] rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5 text-[var(--color-text-global)] shadow-xl">
            <div className="flex justify-end"><button type="button" aria-label="Close" onClick={() => setShowSettings(false)}><X className="h-5 w-5" aria-hidden="true" /></button></div>
            <fieldset>
              <legend className="mb-2 text-sm text-[var(--color-text-primary)]">Rows</legend>
              {(["compact", "cozy", "comfortable", "roomy"] as RowHeight[]).map((height) => (
                <label key={height} className="flex cursor-pointer items-center gap-3 py-1.5 text-lg capitalize">
                  <input type="radio" name="category-row-height" checked={view.rowHeight === height} onChange={() => setView({ ...view, rowHeight: height })} className="h-5 w-5 accent-[#2d6b5a]" />{height}
                </label>
              ))}
            </fieldset>
            <div className="mt-4 flex items-center gap-3 text-sm text-[var(--color-text-primary)]">
              <select aria-label="Rows per page" value={view.pageSize} onChange={(e) => { setView({ ...view, pageSize: Number(e.target.value) }); setPage(1); }} className="h-10 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-base text-[var(--color-input-text)]">
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
              rows per page
            </div>
            <label className="mt-5 flex cursor-pointer items-center gap-3 text-lg"><input type="checkbox" checked={view.zebra} onChange={(e) => setView({ ...view, zebra: e.target.checked })} className="h-5 w-5 accent-[#2d6b5a]" />Zebra striping</label>
          </div>
        ) : null}
      </div>
      <table className="w-full border-collapse text-base text-[var(--color-text-global)]">
        <thead>
          <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-sm font-semibold uppercase">
            <th className="px-5 py-4">Name</th>
            <th className="px-5 py-4 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((category, index) => (
            <tr key={category.id} className={`border-b border-[var(--color-divider-tertiary)] ${view.zebra && index % 2 === 1 ? "bg-[var(--color-container-background-accent)]" : ""}`}>
              <td className={`px-5 ${ROW_PAD[view.rowHeight]}`}>{category.name}</td>
              <td className={`px-5 text-right ${ROW_PAD[view.rowHeight]}`}>
                <span className="inline-flex items-center">
                  <button type="button" onClick={() => setPanel(category)} className="pr-3 text-lg text-[var(--color-link-action)] hover:underline">Edit</button>
                  <span className="border-l border-[var(--color-divider-tertiary)] pl-1">
                    <DropdownMenu
                      trigger={(p) => <button type="button" {...p} aria-label={`More actions for ${category.name}`} className="rounded p-1.5 hover:bg-[var(--color-table-row-hover)]"><ChevronDown className="h-5 w-5" aria-hidden="true" /></button>}
                      items={[{ label: "Remove", onSelect: () => void remove(category) }]}
                    />
                  </span>
                </span>
              </td>
            </tr>
          ))}
          {categories.length === 0 ? <tr><td colSpan={2} className="px-5 py-10 text-center text-[var(--color-text-primary)]">No categories yet. Select New category to add one.</td></tr> : null}
        </tbody>
      </table>
      {categories.length > 0 ? (
        <div className="mt-5 flex items-center justify-end gap-6 text-base text-[var(--color-text-primary)]">
          <span>{start + 1}-{start + rows.length} of {categories.length}</span>
          <span className="flex items-center gap-3">
            <button type="button" aria-label="Previous page" disabled={current <= 1} onClick={() => setPage(current - 1)} className="disabled:opacity-40"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
            <span className="rounded bg-[var(--color-container-background-accent)] px-3 py-2 font-semibold text-[var(--color-text-global)]">{current}</span>
            <button type="button" aria-label="Next page" disabled={current >= pages} onClick={() => setPage(current + 1)} className="disabled:opacity-40"><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
          </span>
        </div>
      ) : null}
      {panel ? (
        <CategoryFormPanel
          categories={categories}
          category={panel === "new" ? undefined : panel}
          onClose={() => setPanel(null)}
          onSave={async (fullName) => {
            if (panel === "new") await createProductCategory(fullName);
            else await renameProductCategory(panel.id, fullName);
            await refresh();
            setPanel(null);
            toast({ variant: "success", title: panel === "new" ? "Category created" : "Category updated" });
          }}
        />
      ) : null}
    </>
  );
}
