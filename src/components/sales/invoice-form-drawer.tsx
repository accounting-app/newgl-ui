"use client";

import { localTodayIso } from "@/shared/utils/date";
import { DateField } from "@/components/ui/date-field";
import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { DocumentLinesEditor } from "@/components/sales/document-lines-editor";
import { draftTotals, toDocumentLines, toDraftLines, type CopiedDocument } from "@/lib/accounting/document-lines";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CreateInvoiceInput, Invoice } from "@/lib/services/invoices-service";
import type { Customer } from "@/lib/services/customers-service";
import type { ProductOrService } from "@/lib/services/products-services-service";

const today = () => localTodayIso();

// Real, local-only invoice creation -- the AR mirror of Bills' add form.
// Collecting a real payment against it (QBO's own "QuickBooks Payments")
// needs a payments processor integration this app doesn't have, so an
// invoice here only ever reaches OPEN/PAID as a status label, same as a
// Bill -- no money actually moves.
export function InvoiceFormDrawer({
  customers,
  productsServices,
  initialCustomerId,
  invoice,
  copied,
  onAddCustomer,
  onSave,
  onClose
}: {
  customers: Customer[];
  productsServices: ProductOrService[];
  /** Pre-selects a customer -- e.g. opening this from that customer's own "Create invoice" row action. */
  initialCustomerId?: string;
  /** The invoice being edited; left out to create one. */
  invoice?: Invoice;
  /** Lines and memo copied from another form, to start a new one with. */
  copied?: CopiedDocument;
  onAddCustomer: (name: string) => Promise<string>;
  onSave: (input: CreateInvoiceInput) => void;
  onClose: () => void;
}) {
  // Doubles as both a selected customer id and (while allowCustomValue is
  // typing a name that doesn't match any option) the raw typed text --
  // same pattern as the Vendor "From/To" field on Bank Transactions.
  const [customerId, setCustomerId] = useState(invoice?.customerId ?? initialCustomerId ?? copied?.customer ?? "");
  const [invoiceNumber, setInvoiceNumber] = useState(invoice?.invoiceNumber ?? "");
  const [invoiceDate, setInvoiceDate] = useState(invoice?.invoiceDate ?? today());
  const [dueDate, setDueDate] = useState(invoice?.dueDate ?? today());
  const [lines, setLines] = useState(() => toDraftLines(invoice ?? copied));
  const [taxRate, setTaxRate] = useState(invoice?.taxRate ? String(invoice.taxRate) : "");
  const [memo, setMemo] = useState(invoice?.memo ?? copied?.memo ?? "");

  const customerOptions = customers.map((c) => ({ value: c.id, label: c.name }));
  const exempt = Boolean(customers.find((c) => c.id === customerId)?.taxExempt);
  const total = draftTotals(lines, exempt ? "" : taxRate).total;

  async function resolveCustomerId(): Promise<string | null> {
    if (customers.some((c) => c.id === customerId)) return customerId;
    const name = customerId.trim();
    if (!name) return null;
    const existing = customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
    return existing ? existing.id : onAddCustomer(name);
  }

  async function handleSubmit() {
    const saved = toDocumentLines(lines);
    const resolvedCustomerId = await resolveCustomerId();
    if (!resolvedCustomerId || saved.length === 0) return;
    onSave({
      customerId: resolvedCustomerId,
      invoiceNumber: invoiceNumber.trim() || undefined,
      invoiceDate,
      dueDate,
      lines: saved,
      taxRate: !exempt && Number(taxRate) > 0 ? Number(taxRate) : 0,
      memo: memo.trim() || undefined
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className="relative flex h-full w-[640px] max-w-full flex-col bg-[var(--color-container-background-primary)] shadow-xl">
        <div className="relative flex items-center justify-center border-b border-[var(--color-divider-tertiary)] px-12 py-4">
          <h2 className="text-base font-semibold text-[var(--color-text-global)]">{invoice ? "Edit invoice" : "Create invoice"}</h2>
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
              <label htmlFor="drawer-invoice-date" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Invoice date</label>
              <DateField id="drawer-invoice-date" value={invoiceDate} onChange={setInvoiceDate} />
            </div>
            <div className="flex-1">
              <label htmlFor="drawer-due-date" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Due date</label>
              <DateField id="drawer-due-date" value={dueDate} onChange={setDueDate} />
            </div>
          </div>
          <InputField label="Invoice # (optional)" placeholder="INV-1001" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
          <DocumentLinesEditor lines={lines} onChange={setLines} taxRate={taxRate} onTaxRateChange={setTaxRate} productsServices={productsServices} exempt={exempt} />
          <Textarea label="Memo (optional)" value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
        </div>

        <div className="flex justify-between gap-2 border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-5 py-3">
          <Button variant="ghost" className="!text-[var(--color-ui-primary)]" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={customerId.trim() === "" || total <= 0}>
            Save invoice
          </Button>
        </div>
      </div>
    </div>
  );
}
