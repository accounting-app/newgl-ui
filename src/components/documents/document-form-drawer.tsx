"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DocumentLinesEditor } from "@/components/sales/document-lines-editor";
import { toDocumentLines, toDraftLines } from "@/lib/accounting/document-lines";
import type { CopiedDraft, KindConfig } from "@/lib/documents/kinds";
import type { DocumentInput, NonPostingDocument, NonPostingLine } from "@/lib/services/documents-service";
import type { ProductOrService } from "@/lib/services/products-services-service";
import type { Account } from "@/modules/accounting/domain/models";
import { localTodayIso } from "@/shared/utils/date";

type Contact = { id: string; name: string; taxExempt?: boolean };
type ExpenseLine = { id: number; accountId: string; description: string; amount: string };

const blankExpense = (id: number): ExpenseLine => ({ id, accountId: "", description: "", amount: "" });
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
// The same accounts a bill's lines take, so a purchase order can become one.
const PURCHASE_CATEGORIES = new Set<Account["category"]>(["EXPENSE", "OTHER_EXPENSE"]);

function expenseLines(saved: NonPostingDocument | undefined, copied: CopiedDraft | undefined): ExpenseLine[] {
  const from = saved
    ? saved.lines.map((l) => ({ accountId: l.accountId ?? "", description: l.description ?? "", amount: l.amount.toFixed(2) }))
    : (copied?.lines ?? []).map((l) => ({ accountId: l.accountId ?? "", description: l.description ?? "", amount: l.amount }));
  return from.length ? from.map((l, i) => ({ ...l, id: i + 1 })) : [blankExpense(1), blankExpense(2)];
}

/** The form for a purchase order (category lines) or a sales order, delayed charge or delayed credit (product lines). */
export function DocumentFormDrawer({
  config,
  contacts,
  productsServices,
  accounts,
  document,
  copied,
  onSave,
  onClose
}: {
  config: KindConfig;
  contacts: Contact[];
  productsServices: ProductOrService[];
  accounts: Account[];
  /** The one being edited; left out to create one. */
  document?: NonPostingDocument;
  copied?: CopiedDraft;
  onSave: (input: DocumentInput) => Promise<void>;
  onClose: () => void;
}) {
  const isPurchase = config.kind === "PURCHASE_ORDER";
  const noTax = config.kind === "DELAYED_CREDIT";
  const [contactId, setContactId] = useState(() => document?.contactId ?? contacts.find((c) => c.name === copied?.contactName)?.id ?? "");
  const [docNumber, setDocNumber] = useState(document?.docNumber ?? "");
  const [docDate, setDocDate] = useState(document?.docDate ?? localTodayIso());
  const [dueDate, setDueDate] = useState(document?.dueDate ?? "");
  const [memo, setMemo] = useState(document?.memo ?? copied?.memo ?? "");
  const [taxRate, setTaxRate] = useState(document?.taxRate ? String(document.taxRate) : "");
  const [lines, setLines] = useState(() =>
    toDraftLines(document ?? (copied ? { amount: 0, lines: copied.lines.map((l) => ({ description: l.description, amount: Number(l.amount) || 0 })) } : undefined))
  );
  const [purchase, setPurchase] = useState(() => expenseLines(document, copied));
  const [saving, setSaving] = useState(false);

  const exempt = Boolean(contacts.find((c) => c.id === contactId)?.taxExempt);
  const saved: NonPostingLine[] = isPurchase
    ? purchase.filter((l) => Number(l.amount) > 0).map((l) => ({ accountId: l.accountId || undefined, description: l.description.trim() || undefined, amount: Math.round(Number(l.amount) * 100) / 100 }))
    : toDocumentLines(lines).map((l) => (noTax ? { ...l, taxable: undefined } : l));
  const missingAccount = isPurchase && saved.some((l) => !l.accountId);
  const purchaseTotal = saved.reduce((sum, l) => sum + l.amount, 0);
  const accountOptions = accounts.filter((a) => PURCHASE_CATEGORIES.has(a.category) && a.status === "ACTIVE").map((a) => ({ value: a.id, label: a.name }));
  const update = (id: number, patch: Partial<ExpenseLine>) => setPurchase((current) => current.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  async function submit() {
    setSaving(true);
    try {
      await onSave({
        kind: config.kind,
        contactId,
        docNumber: docNumber.trim(),
        docDate,
        dueDate: dueDate || undefined,
        lines: saved,
        taxRate: !exempt && !noTax && !isPurchase && Number(taxRate) > 0 ? Number(taxRate) : 0,
        memo: memo.trim()
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div role="dialog" aria-label={config.title} className="relative flex h-full w-[640px] max-w-full flex-col bg-[var(--color-container-background-primary)] shadow-xl">
        <div className="relative flex items-center justify-center border-b border-[var(--color-divider-tertiary)] px-12 py-4">
          <h2 className="text-base font-semibold text-[var(--color-text-global)]">{document ? "Edit" : "Create"} {config.title.toLowerCase()}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-1/2 -translate-y-1/2 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Select
            label={config.contact === "vendor" ? "Vendor" : "Customer"}
            value={contactId}
            onChange={setContactId}
            options={contacts.map((c) => ({ value: c.id, label: c.name }))}
            placeholder={`Choose a ${config.contact}`}
            allowCustomValue={false}
          />
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="document-date" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">{config.title} date</label>
              <DateField id="document-date" value={docDate} onChange={setDocDate} />
            </div>
            <div className="flex-1">
              <label htmlFor="document-due" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">{config.dueLabel}</label>
              <DateField id="document-due" value={dueDate} onChange={setDueDate} />
            </div>
          </div>
          <InputField label={`${config.title} no. (optional)`} value={docNumber} onChange={(e) => setDocNumber(e.target.value)} />

          {isPurchase ? (
            <div className="flex flex-col gap-2">
              {purchase.map((line, index) => (
                <div key={line.id} className="flex items-end gap-2">
                  <div className="w-52">
                    <Select label={index === 0 ? "Category" : undefined} value={line.accountId} onChange={(value) => update(line.id, { accountId: value })} options={accountOptions} placeholder="Select a category" allowCustomValue={false} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <InputField aria-label={`Line ${index + 1} description`} placeholder="Description" value={line.description} onChange={(e) => update(line.id, { description: e.target.value })} />
                  </div>
                  <div className="w-28">
                    <NumberField aria-label={`Line ${index + 1} amount`} currency placeholder="0.00" value={line.amount} onChange={(e) => update(line.id, { amount: e.target.value })} />
                  </div>
                  <button type="button" aria-label={`Delete line ${index + 1}`} disabled={purchase.length === 1} onClick={() => setPurchase((c) => c.filter((l) => l.id !== line.id))} className="pb-2 text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)] disabled:opacity-40">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => setPurchase((c) => [...c, blankExpense(Math.max(0, ...c.map((l) => l.id)) + 1)])} className="self-start text-sm font-medium text-[var(--color-ui-primary)] hover:underline">
                + Add lines
              </button>
              <p className="self-end text-base font-semibold text-[var(--color-text-global)]">Total {money(purchaseTotal)}</p>
              {missingAccount ? <p className="text-sm text-[var(--color-negative)]">Choose a category on every line with an amount.</p> : null}
            </div>
          ) : (
            <DocumentLinesEditor lines={lines} onChange={setLines} taxRate={taxRate} onTaxRateChange={setTaxRate} productsServices={productsServices} exempt={exempt} noTax={noTax} />
          )}
          <Textarea label="Memo (optional)" value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
        </div>

        <div className="flex justify-between gap-2 border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-5 py-3">
          <Button variant="ghost" className="!text-[var(--color-ui-primary)]" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={saving || !contactId || !docDate || saved.length === 0 || missingAccount}>Save {config.title.toLowerCase()}</Button>
        </div>
      </div>
    </div>
  );
}
