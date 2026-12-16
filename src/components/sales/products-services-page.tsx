"use client";

import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { useEffect, useState, type FormEvent } from "react";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import type { ProductServiceType } from "@/lib/services/products-services-service";
import { useSalesData } from "@/components/sales/use-sales-data";
import { ImportProductsServicesModal } from "@/components/sales/import-products-services-modal";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Phase 1.5, Step 6: real Products & Services list, plus a real "Import
// items" CSV wizard (thin config of the shared CsvImportWizard, same as
// Vendors'/Customers').
export function ProductsServicesPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { productsServices, addProductOrService, updateProductOrService, removeProduct } = useSalesData();

  const [showForm, setShowForm] = useState(false);
  // "Add product or service" from Create actions opens the form straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== "1") return;
    setShowForm(true);
    if (params.get("type") === "product") setType("PRODUCT");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const [showImport, setShowImport] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<ProductServiceType>("SERVICE");
  const [salesPrice, setSalesPrice] = useState("");
  const [description, setDescription] = useState("");
  const [sku, setSku] = useState("");

  function resetForm() {
    setName("");
    setType("SERVICE");
    setSalesPrice("");
    setDescription("");
    setSku("");
    setShowForm(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    const parsedPrice = Number(salesPrice);
    try {
      await addProductOrService({
        name: name.trim(),
        type,
        salesPrice: salesPrice.trim() && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
        description: description.trim() || undefined,
        sku: sku.trim() || undefined
      });
      toast({ variant: "success", title: "Item created" });
      resetForm();
    } catch (err) {
      toast({ variant: "error", title: "Could not create this item", description: err instanceof Error ? err.message : undefined });
    }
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

  if (productsServices.length === 0 && !showForm) {
    return (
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
            <Button variant="primary" onClick={() => setShowForm(true)}>Create items</Button>
            <Button variant="secondary" onClick={() => setShowImport(true)}>
              Import items
            </Button>
          </div>
        </div>
        <Package className="hidden h-28 w-28 shrink-0 text-[var(--color-positive)] lg:block" aria-hidden="true" />
        {showImport ? (
          <ImportProductsServicesModal onClose={() => setShowImport(false)} onCreateProduct={addProductOrService} />
        ) : null}
      </div>
    );
  }

  return (
    <>
      <PageBreadcrumb section="Sales &amp; Get Paid" title="Products &amp; Services" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Products &amp; Services</h1>
        <div className="flex items-center gap-2">
          <Button variant={showForm ? "secondary" : "primary"} onClick={() => setShowForm((v) => !v)}>{showForm ? "Cancel" : "Create items"}</Button>
          <Button variant="secondary" onClick={() => setShowImport(true)}>
            Import items
          </Button>
        </div>
      </div>
      {showImport ? <ImportProductsServicesModal onClose={() => setShowImport(false)} onCreateProduct={addProductOrService} /> : null}

      {showForm ? (
        <Card title="Add a product or service" className="mb-4">
          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[180px] flex-1">
              <InputField label="Name" placeholder="e.g. Consulting hour" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="w-40">
              <Select
                label="Type"
                value={type}
                onChange={(v) => setType(v as ProductServiceType)}
                options={[
                  { value: "SERVICE", label: "Service" },
                  { value: "PRODUCT", label: "Product" }
                ]}
                placeholder="Type"
                allowCustomValue={false}
              />
            </div>
            <div className="w-36">
              <NumberField label="Sales price (optional)" currency placeholder="0.00" value={salesPrice} onChange={(e) => setSalesPrice(e.target.value)} />
            </div>
            <div className="w-36">
              <InputField label="SKU (optional)" value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
            <div className="min-w-[160px] flex-1">
              <InputField label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <Button variant="primary" type="submit" disabled={name.trim() === ""}>
              Add item
            </Button>
          </form>
        </Card>
      ) : null}

      <div className="tw-override overflow-auto rounded-lg border border-[var(--color-divider-tertiary)]">
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className="px-2 pb-[5px] pt-2 text-left align-middle">Name</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Type</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Description</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Sales price</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-center align-middle">Taxable</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {productsServices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-10 text-center text-sm text-[var(--color-text-disabled)]">
                  No items yet.
                </td>
              </tr>
            ) : (
              productsServices.map((item) => (
                <tr key={item.id} className="border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                  <td className="p-2 align-top text-[13px] font-medium text-[var(--color-text-global)]">{item.name}</td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{item.type === "SERVICE" ? "Service" : "Product"}</td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{item.description || "--"}</td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right text-[13px] text-[var(--color-text-global)]">{item.salesPrice != null ? formatMoney(item.salesPrice) : "--"}</td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 text-center align-top">
                    <input type="checkbox" aria-label={`${item.name} is taxable`} checked={Boolean(item.taxable)} onChange={(event) => void handleTaxable(item.id, event.target.checked)} />
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right">
                    <button type="button" onClick={() => handleDelete(item.id)} className="text-sm font-medium text-[var(--color-negative)] hover:underline">
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
