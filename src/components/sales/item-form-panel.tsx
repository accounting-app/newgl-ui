"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CategoryFormPanel } from "@/components/sales/category-form-panel";
import { useProductCategories } from "@/lib/hooks/use-product-categories";
import { useVendors } from "@/lib/hooks/use-vendors";
import type { CreateProductInput, ProductOrService, ProductServiceType } from "@/lib/services/products-services-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";

export type ItemKind = "SERVICE" | "NON_INVENTORY";
const KIND_OPTIONS = [
  { value: "SERVICE", label: "Service" },
  { value: "NON_INVENTORY", label: "Non-inventory" }
];
const LABEL = "mb-1 block text-base text-[var(--color-text-primary)]";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="mb-6 rounded-lg bg-[var(--color-container-background-primary)] px-7 py-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left text-2xl font-semibold text-[var(--color-text-global)]">
        {title}
        <ChevronUp className={`h-5 w-5 transition-transform ${open ? "" : "rotate-180"}`} aria-hidden="true" />
      </button>
      {open ? <div className="mt-6">{children}</div> : null}
    </section>
  );
}

/**
 * QuickBooks' "Add a new service / product" side panel (/items?itemId=new&itemType=...): Basic info, Sales and Purchasing.
 * Adding an image needs file storage, so it is left out.
 */
export function ItemFormPanel({ open, initialKind = "SERVICE", item, onClose, onSave }: { open: boolean; initialKind?: ItemKind; /** When set, the panel edits this item instead of adding one. */ item?: ProductOrService | null; onClose: () => void; onSave: (input: CreateProductInput) => Promise<void> }) {
  const { items: vendors } = useVendors();
  const { categories, add: addCategory } = useProductCategories();
  const [showCategory, setShowCategory] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [kind, setKind] = useState<ItemKind>(initialKind);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [incomeId, setIncomeId] = useState("");
  const [buys, setBuys] = useState(false);
  const [purchaseDescription, setPurchaseDescription] = useState("");
  const [cost, setCost] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [expenseId, setExpenseId] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (!item) return setKind(initialKind);
    // Editing: start from what is saved.
    setKind(item.type === "SERVICE" ? "SERVICE" : "NON_INVENTORY");
    setName(item.name); setSku(item.sku ?? ""); setCategory(item.category ?? ""); setDescription(item.description ?? "");
    setPrice(item.salesPrice != null ? String(item.salesPrice) : ""); setIncomeId(item.incomeAccountId ?? "");
    const buysIt = Boolean(item.expenseAccountId || item.purchaseCost != null || item.purchaseDescription || item.preferredVendorId);
    setBuys(buysIt); setPurchaseDescription(item.purchaseDescription ?? ""); setCost(item.purchaseCost != null ? String(item.purchaseCost) : "");
    setVendorId(item.preferredVendorId ?? ""); setExpenseId(item.expenseAccountId ?? "");
  }, [open, initialKind, item]);
  useEffect(() => {
    if (!open) return;
    void getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [open]);

  const incomeOptions = useMemo(() => accounts.filter((a) => a.status === "ACTIVE" && (a.category === "INCOME" || a.category === "OTHER_INCOME")).map((a) => ({ value: a.id, label: a.name })), [accounts]);
  const expenseOptions = useMemo(() => accounts.filter((a) => a.status === "ACTIVE" && (a.category === "EXPENSE" || a.category === "OTHER_EXPENSE")).map((a) => ({ value: a.id, label: a.name })), [accounts]);
  const vendorOptions = useMemo(() => vendors.map((v) => ({ value: v.id, label: v.name })), [vendors]);
  // QuickBooks fills the income account with "Services" (or "Sales") until another is picked.
  useEffect(() => {
    if (!incomeId && incomeOptions.length) setIncomeId((incomeOptions.find((o) => o.label === (kind === "SERVICE" ? "Services" : "Sales")) ?? incomeOptions[0]).value);
  }, [incomeOptions, kind, incomeId]);

  function reset() {
    setName(""); setSku(""); setCategory(""); setDescription(""); setPrice(""); setIncomeId(""); setBuys(false);
    setPurchaseDescription(""); setCost(""); setVendorId(""); setExpenseId(""); setTried(false); setError("");
  }

  async function submit(after: "new" | "close") {
    setTried(true);
    setError("");
    if (!name.trim() || !incomeId || (buys && !expenseId)) return;
    const type: ProductServiceType = kind === "SERVICE" ? "SERVICE" : "PRODUCT";
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        type,
        sku: sku.trim() || undefined,
        category: category.trim() || undefined,
        description: description.trim() || undefined,
        salesPrice: price.trim() && Number.isFinite(Number(price)) ? Number(price) : undefined,
        incomeAccountId: incomeId,
        ...(!buys && item ? { purchaseDescription: undefined, purchaseCost: undefined, preferredVendorId: undefined, expenseAccountId: undefined } : {}),
        ...(buys ? { purchaseDescription: purchaseDescription.trim() || undefined, purchaseCost: cost.trim() && Number.isFinite(Number(cost)) ? Number(cost) : undefined, preferredVendorId: vendorId || undefined, expenseAccountId: expenseId } : {})
      });
      reset();
      if (after === "close" || item) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this item.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;
  const noun = kind === "SERVICE" ? "service" : "product";
  const categoryOptions = categories.map((c) => ({ value: c.name, label: c.name }));
  const bad = "border-[var(--color-negative)]";
  return (
    <div className="fixed inset-0 z-50 flex">
      <button type="button" aria-label="Close" onClick={onClose} className="h-full flex-1 bg-black/40" />
      <aside className="flex h-screen w-[1160px] max-w-full flex-col bg-[var(--color-container-background-secondary,#f4f5f8)] text-[var(--color-text-primary)] shadow-2xl">
        <header className="relative flex items-center justify-center bg-[var(--color-container-background-primary)] px-6 py-5">
          <h2 className="text-xl text-[var(--color-text-global)]">{item ? `Edit ${noun}` : `Add a new ${noun}`}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-1/2 -translate-y-1/2 rounded border border-transparent p-1 text-[var(--color-text-global)] focus:border-[#2d6b5a]"><X className="h-6 w-6" aria-hidden="true" /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 pt-6">
          <Section title="Basic info">
            <div className="flex gap-6">
              <div className="min-w-0 flex-1 space-y-5">
                <div>
                  <label className={LABEL} htmlFor="item-name">Name*</label>
                  <InputField id="item-name" value={name} onChange={(e) => setName(e.target.value)} className={tried && !name.trim() ? bad : ""} />
                  {tried && !name.trim() ? <p className="mt-1 text-sm text-[var(--color-negative)]">Enter a name</p> : null}
                </div>
                <Select label="Item type" value={kind} onChange={(v) => setKind(v as ItemKind)} options={KIND_OPTIONS} placeholder="" allowCustomValue={false} />
              </div>
              <div className="flex h-[180px] w-[180px] shrink-0 flex-col items-center justify-center rounded border border-dashed border-[var(--color-divider-tertiary)] text-center text-base text-[var(--color-text-primary)]" title="Adding an image isn't available yet">Images aren&apos;t available yet</div>
            </div>
            <div className="mt-5">
              <label className={`${LABEL} font-semibold underline decoration-dotted underline-offset-4`} htmlFor="item-sku">SKU</label>
              <InputField id="item-sku" value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
            <div className="mt-5">
              <span title="A category is the way to classify the products and services you sell." className={`${LABEL} w-fit underline decoration-dotted underline-offset-4`}>Category</span>
              <Select value={category} onChange={setCategory} options={categoryOptions} placeholder="" allowCustomValue={false} onAddNew={() => setShowCategory(true)} addNewLabel="Add new" />
            </div>
          </Section>

          <Section title="Sales">
            <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            <div className="mt-5 grid grid-cols-2 gap-6">
              <NumberField label="Price/rate" currency value={price} onChange={(e) => setPrice(e.target.value)} />
              <div>
                <Select label="Income account*" value={incomeId} onChange={setIncomeId} options={incomeOptions} placeholder="Select an account" allowCustomValue={false} />
                {tried && !incomeId ? <p className="mt-1 text-sm text-[var(--color-negative)]">Select an account</p> : null}
              </div>
            </div>
          </Section>

          <Section title="Purchasing">
            <label className="flex items-center gap-3 text-lg text-[var(--color-text-global)]">
              <input type="checkbox" checked={buys} onChange={(e) => setBuys(e.target.checked)} className="h-5 w-5 accent-[#2d6b5a]" />
              I purchase this {noun} from a vendor.
            </label>
            {buys ? (
              <div className="mt-6 space-y-5">
                <Textarea label="Purchase description" value={purchaseDescription} onChange={(e) => setPurchaseDescription(e.target.value)} rows={2} />
                <div className="grid grid-cols-2 gap-6">
                  <NumberField label="Purchase cost" currency value={cost} onChange={(e) => setCost(e.target.value)} />
                  <Select label="Preferred vendor" value={vendorId} onChange={setVendorId} options={vendorOptions} placeholder="Select a preferred vendor" allowCustomValue={false} />
                </div>
                <div className="w-1/2 pr-3">
                  <Select label="Expense account*" value={expenseId} onChange={setExpenseId} options={expenseOptions} placeholder="Select an account" allowCustomValue={false} />
                  {tried && !expenseId ? <p className="mt-1 text-sm text-[var(--color-negative)]">Select an account</p> : null}
                </div>
              </div>
            ) : null}
          </Section>
          {error ? <p role="alert" className="mb-4 text-base text-[var(--color-negative)]">{error}</p> : null}
        </div>
        <footer className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-8 py-4">
          <button type="button" onClick={onClose} className="text-lg text-[#0b5d4b] hover:underline dark:text-[var(--color-link-action)]">Cancel</button>
          <div className="flex gap-3">
            {item ? null : <Button variant="secondary" disabled={saving} onClick={() => void submit("new")}>Save and new</Button>}
            <Button variant="primary" disabled={saving} onClick={() => void submit("close")}>{saving ? "Saving..." : "Save and close"}</Button>
          </div>
        </footer>
      </aside>
      {showCategory ? (
        <CategoryFormPanel
          categories={categories}
          onClose={() => setShowCategory(false)}
          onSave={async (fullName) => {
            const created = await addCategory(fullName);
            setCategory(created.name);
            setShowCategory(false);
          }}
        />
      ) : null}
    </div>
  );
}
