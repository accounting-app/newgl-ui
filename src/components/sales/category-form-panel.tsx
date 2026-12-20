"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import type { ProductCategory } from "@/lib/services/product-categories-service";

/** QuickBooks' "Create Category" side panel: a name and an optional parent ("This category is a sub-category"). */
export function CategoryFormPanel({ categories, category, onClose, onSave }: { categories: ProductCategory[]; category?: ProductCategory; onClose: () => void; onSave: (fullName: string) => Promise<void> }) {
  // Editing a category pre-fills the name and, for a sub-category, its parent.
  const initialParent = category?.name.includes(":") ? category.name.slice(0, category.name.lastIndexOf(":")) : "";
  const initialName = category ? category.name.slice(initialParent ? initialParent.length + 1 : 0) : "";
  const [name, setName] = useState(initialName);
  const [isSub, setIsSub] = useState(Boolean(initialParent));
  const [parent, setParent] = useState(initialParent);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Only top-level and one-level-deep parents; a name can't contain a colon because that marks the parent.
  const parentOptions = categories.filter((c) => !category || (c.name !== category.name && !c.name.startsWith(`${category.name}:`))).map((c) => ({ value: c.name, label: c.name }));
  const trimmed = name.trim();
  const invalid = !trimmed || trimmed.includes(":") || (isSub && !parent);

  const dirty = trimmed !== initialName || isSub !== Boolean(initialParent) || (isSub && parent !== initialParent);
  async function close() {
    if (dirty && !saving && !(await requestConfirmation({ title: "Do you want to leave without saving?", message: "", confirmLabel: "Yes", cancelLabel: "No" }))) return;
    onClose();
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await onSave(isSub ? `${parent}:${trimmed}` : trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this category.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex">
      <button type="button" aria-label="Close" onClick={() => void close()} className="h-full flex-1 bg-black/40" />
      <aside className="flex h-screen w-[1160px] max-w-full flex-col bg-[var(--color-container-background-primary)] text-[var(--color-text-primary)] shadow-2xl">
        <header className="relative flex items-center justify-center px-6 py-5">
          <h2 className="text-xl text-[var(--color-text-global)]">{category ? "Update Category" : "Create Category"}</h2>
          <button type="button" onClick={() => void close()} aria-label="Close" className="absolute right-5 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-global)]"><X className="h-6 w-6" aria-hidden="true" /></button>
        </header>
        <div className="flex-1 px-6 pt-4">
          <label htmlFor="category-name" className="mb-1 block text-base">Category Name</label>
          <InputField id="category-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !invalid) void save(); }} />
          {trimmed.includes(":") ? <p className="mt-1 text-sm text-[var(--color-negative)]">A category name can&apos;t contain a colon. Use the sub-category option instead.</p> : null}
          <label className="mt-5 flex items-center gap-3 text-lg text-[var(--color-text-global)]">
            <input type="checkbox" checked={isSub} onChange={(e) => setIsSub(e.target.checked)} className="h-5 w-5 accent-[#2d6b5a]" />
            This category is a sub-category
          </label>
          {isSub ? <div className="mt-4"><Select label="Parent category" value={parent} onChange={setParent} options={parentOptions} placeholder="Select a parent category" allowCustomValue={false} /></div> : null}
          {error ? <p role="alert" className="mt-4 text-base text-[var(--color-negative)]">{error}</p> : null}
        </div>
        <footer className="flex justify-end border-t border-[var(--color-divider-tertiary)] px-8 py-4">
          <Button variant="primary" disabled={invalid || saving} onClick={() => void save()}>{saving ? "Saving..." : "Save"}</Button>
        </footer>
      </aside>
    </div>
  );
}
