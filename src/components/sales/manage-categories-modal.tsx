"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { deleteProductCategory, renameProductCategory, type ProductCategory } from "@/lib/services/product-categories-service";

/** Rename or delete product categories. Renaming also renames the sub-categories and the items in them; deleting leaves items uncategorized. */
export function ManageCategoriesModal({ open, categories, itemCounts, onClose, onChanged }: { open: boolean; categories: ProductCategory[]; itemCounts: Map<string, number>; onClose: () => void; onChanged: () => Promise<void> }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  async function rename() {
    if (!editing) return;
    try {
      await renameProductCategory(editing.id, editing.name.trim());
      setEditing(null);
      await onChanged();
    } catch (err) {
      toast({ variant: "error", title: "Could not rename this category", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function remove(category: ProductCategory) {
    const used = itemCounts.get(category.name) ?? 0;
    const ok = await requestConfirmation({ title: "Delete this category?", message: `${category.name}${used ? ` has ${used} item${used === 1 ? "" : "s"}; they will become uncategorized.` : " has no items."} Its sub-categories are deleted too.`, confirmLabel: "Yes", cancelLabel: "No", warning: true });
    if (!ok) return;
    try {
      await deleteProductCategory(category.id);
      await onChanged();
    } catch (err) {
      toast({ variant: "error", title: "Could not delete this category", description: err instanceof Error ? err.message : undefined });
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Manage categories" size="md">
      {categories.length === 0 ? <p className="py-6 text-sm text-[var(--color-text-primary)]">No categories yet. Add one from an item&apos;s Category field.</p> : (
        <ul className="divide-y divide-[var(--color-divider-tertiary)]">
          {categories.map((category) => (
            <li key={category.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              {editing?.id === category.id ? (
                <input autoFocus value={editing.name} onChange={(e) => setEditing({ id: category.id, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") void rename(); if (e.key === "Escape") setEditing(null); }} className="h-8 flex-1 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 text-[var(--color-input-text)]" />
              ) : (
                <span className="text-[var(--color-text-global)]">{category.name} <span className="text-[var(--color-text-disabled)]">({itemCounts.get(category.name) ?? 0})</span></span>
              )}
              <span className="flex gap-3">
                {editing?.id === category.id ? (
                  <>
                    <button type="button" onClick={() => void rename()} className="text-[var(--color-link-action)] hover:underline">Save</button>
                    <button type="button" onClick={() => setEditing(null)} className="text-[var(--color-link-action)] hover:underline">Cancel</button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setEditing({ id: category.id, name: category.name })} className="text-[var(--color-link-action)] hover:underline">Rename</button>
                    <button type="button" onClick={() => void remove(category)} className="text-[var(--color-negative)] hover:underline">Delete</button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end"><Button variant="secondary" onClick={onClose}>Done</Button></div>
    </Modal>
  );
}
