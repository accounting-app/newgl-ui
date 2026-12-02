"use client";

import { localTodayIso } from "@/shared/utils/date";
import { DateField } from "@/components/ui/date-field";
import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Estimate } from "@/lib/services/estimates-service";
import type { Customer } from "@/lib/services/customers-service";
import type { ProductOrService } from "@/lib/services/products-services-service";

const today = () => localTodayIso();

// Real, local-only estimate creation -- mirrors InvoiceFormDrawer. There's
// no e-signature/online-approval collection here (that needs a real
// e-signature integration), so an estimate only ever moves between Open/
// Accepted/Declined as a status you set yourself, not something a
// customer confirms online.
export function EstimateFormDrawer({
  customers,
  productsServices,
  onAddCustomer,
  onSave,
  onClose
}: {
  customers: Customer[];
  productsServices: ProductOrService[];
  onAddCustomer: (name: string) => Promise<string>;
  onSave: (input: Omit<Estimate, "id" | "createdAt" | "status">) => void;
  onClose: () => void;
}) {
  const [customerId, setCustomerId] = useState("");
  const [estimateNumber, setEstimateNumber] = useState("");
  const [estimateDate, setEstimateDate] = useState(today());
  const [expirationDate, setExpirationDate] = useState("");
  const [productServiceId, setProductServiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");

  const customerOptions = customers.map((c) => ({ value: c.id, label: c.name }));
  const productOptions = productsServices.map((p) => ({ value: p.id, label: p.name, rightLabel: p.type === "SERVICE" ? "Service" : "Product" }));

  /** Picking a saved item fills in its sales price -- same as InvoiceFormDrawer; Amount stays editable after. */
  function handleProductServiceChange(nextProductServiceId: string) {
    setProductServiceId(nextProductServiceId);
    const selected = productsServices.find((p) => p.id === nextProductServiceId);
    if (selected?.salesPrice != null) {
      setAmount(String(selected.salesPrice));
    }
  }

  async function resolveCustomerId(): Promise<string | null> {
    if (customers.some((c) => c.id === customerId)) return customerId;
    const name = customerId.trim();
    if (!name) return null;
    const existing = customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
    return existing ? existing.id : onAddCustomer(name);
  }

  async function handleSubmit() {
    const parsedAmount = Number(amount);
    const resolvedCustomerId = await resolveCustomerId();
    if (!resolvedCustomerId || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    onSave({
      customerId: resolvedCustomerId,
      estimateNumber: estimateNumber.trim() || undefined,
      estimateDate,
      expirationDate: expirationDate || undefined,
      amount: parsedAmount,
      productServiceId: productServiceId || undefined,
      memo: memo.trim() || undefined
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className="relative flex h-full w-[420px] max-w-full flex-col bg-[var(--color-container-background-primary)] shadow-xl">
        <div className="relative flex items-center justify-center border-b border-[var(--color-divider-tertiary)] px-12 py-4">
          <h2 className="text-base font-semibold text-[var(--color-text-global)]">Create estimate</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-1/2 -translate-y-1/2 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Select
            label="Customer"
            value={customerId}
            onChange={setCustomerId}
            options={customerOptions}
            placeholder="Choose a customer"
            allowCustomValue
            onAddNew={async () => {
              const resolved = await resolveCustomerId();
              if (resolved) setCustomerId(resolved);
            }}
            addNewLabel="+ Add new customer"
          />

          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="drawer-estimate-date" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Estimate date</label>
              <DateField id="drawer-estimate-date" value={estimateDate} onChange={setEstimateDate} />
            </div>
            <div className="flex-1">
              <label htmlFor="drawer-expiration-date-optional" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Expiration date (optional)</label>
              <DateField id="drawer-expiration-date-optional" value={expirationDate} onChange={setExpirationDate} />
            </div>
          </div>
          <InputField label="Estimate # (optional)" placeholder="EST-1001" value={estimateNumber} onChange={(e) => setEstimateNumber(e.target.value)} />
          <Select label="Product/Service (optional)" value={productServiceId} onChange={handleProductServiceChange} options={productOptions} placeholder="None" allowCustomValue={false} />
          <NumberField label="Amount" currency placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Textarea label="Memo (optional)" value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
        </div>

        <div className="flex justify-between gap-2 border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-5 py-3">
          <Button variant="ghost" className="!text-[var(--color-ui-primary)]" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={customerId.trim() === "" || amount.trim() === ""}>
            Save estimate
          </Button>
        </div>
      </div>
    </div>
  );
}
