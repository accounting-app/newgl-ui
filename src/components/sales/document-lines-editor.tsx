"use client";

import { useCompanyData } from "@/lib/local-store/use-company-data";
import { Trash2 } from "lucide-react";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { blankLine, draftTotals, withQtyRate, type DraftLine } from "@/lib/accounting/document-lines";
import type { SalesTaxRate } from "@/lib/accounting/sales-tax";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey } from "@/lib/local-store/use-local-collection";
import type { ProductOrService } from "@/lib/services/products-services-service";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** The product lines, sales tax and totals of an invoice or estimate. */
export function DocumentLinesEditor({
  lines,
  onChange,
  taxRate,
  onTaxRateChange,
  productsServices,
  exempt = false,
  noTax = false
}: {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  taxRate: string;
  onTaxRateChange: (value: string) => void;
  productsServices: ProductOrService[];
  /** The chosen customer pays no sales tax. */
  exempt?: boolean;
  /** The document carries no sales tax at all. */
  noTax?: boolean;
}) {
  const { activeCompany } = useCompany();
  const [savedRates] = useCompanyData<SalesTaxRate[]>(activeCompany ? companyScopedKey(activeCompany.name, "sales-tax-rates") : "newgl:phase1:pending:sales-tax-rates", []);
  const options = productsServices.map((p) => ({ value: p.id, label: p.name, rightLabel: p.type === "SERVICE" ? "Service" : "Product" }));
  const totals = draftTotals(lines, exempt || noTax ? "" : taxRate);
  const update = (id: number, patch: Partial<DraftLine>) => onChange(lines.map((line) => (line.id === id ? withQtyRate(line, patch) : line)));

  function pickItem(line: DraftLine, productServiceId: string) {
    const item = productsServices.find((p) => p.id === productServiceId);
    const price = item?.salesPrice != null ? String(item.salesPrice) : line.rate;
    update(line.id, { productServiceId, description: line.description || (item?.description ?? ""), qty: line.qty || "1", rate: price, taxable: Boolean(item?.taxable) });
  }

  return (
    <div className="flex flex-col gap-3">
      {lines.map((line, index) => (
        <div key={line.id} className="rounded-md border border-[var(--color-divider-tertiary)] p-3">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Select label={`Product/Service ${index + 1}`} value={line.productServiceId} onChange={(value) => pickItem(line, value)} options={options} placeholder="None" allowCustomValue={false} />
            </div>
            <button type="button" aria-label={`Delete line ${index + 1}`} disabled={lines.length === 1} onClick={() => onChange(lines.filter((l) => l.id !== line.id))} className="pb-2 text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)] disabled:opacity-40">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-2">
            <InputField aria-label={`Line ${index + 1} description`} placeholder="Description" value={line.description} onChange={(event) => update(line.id, { description: event.target.value })} />
          </div>
          <div className="mt-2 flex items-end gap-2">
            <div className="w-20">
              <NumberField label="Qty" aria-label={`Line ${index + 1} quantity`} value={line.qty} onChange={(event) => update(line.id, { qty: event.target.value })} />
            </div>
            <div className="w-28">
              <NumberField label="Rate" aria-label={`Line ${index + 1} rate`} currency value={line.rate} onChange={(event) => update(line.id, { rate: event.target.value })} />
            </div>
            <div className="w-32">
              <NumberField label="Amount" aria-label={`Line ${index + 1} amount`} currency placeholder="0.00" value={line.amount} onChange={(event) => update(line.id, { amount: event.target.value })} />
            </div>
            <label className={noTax ? "hidden" : "flex items-center gap-1.5 pb-2 text-sm text-[var(--color-text-primary)]"}>
              <input type="checkbox" checked={line.taxable} onChange={(event) => update(line.id, { taxable: event.target.checked })} />
              Tax
            </label>
          </div>
        </div>
      ))}

      <button type="button" onClick={() => onChange([...lines, blankLine(Math.max(0, ...lines.map((l) => l.id)) + 1)])} className="self-start text-sm font-medium text-[var(--color-ui-primary)] hover:underline">
        + Add lines
      </button>

      <div className="flex flex-col items-end gap-2 border-t border-[var(--color-divider-tertiary)] pt-3 text-sm text-[var(--color-text-global)]">
        <p>Subtotal {money(totals.subtotal)}</p>
        {exempt && !noTax ? <p className="text-[var(--color-text-primary)]">This customer is tax exempt.</p> : null}
        <div className={exempt || noTax ? "hidden" : "flex items-center gap-2"}>
          {savedRates.map((rate) => (
            <button key={rate.id} type="button" onClick={() => onTaxRateChange(String(rate.percent))} className="text-[var(--color-link-action)] hover:underline">
              {rate.name} ({rate.percent}%)
            </button>
          ))}
          <span className="text-[var(--color-text-primary)]">Sales tax %</span>
          <div className="w-24">
            <NumberField aria-label="Sales tax percent" placeholder="0" value={taxRate} onChange={(event) => onTaxRateChange(event.target.value)} />
          </div>
          <span>{money(totals.tax)}</span>
        </div>
        <p className="text-base font-semibold">Total {money(totals.total)}</p>
      </div>
    </div>
  );
}
