import { taxCents } from "@/lib/accounting/sales-tax";

/** A line as the API stores it on an invoice or estimate. */
export type DocumentLine = {
  productServiceId?: string;
  description?: string;
  qty?: number;
  rate?: number;
  amount: number;
  taxable?: boolean;
  /** QuickBooks' optional Service date column (YYYY-MM-DD). */
  serviceDate?: string;
};

/** A line while it is being typed. */
export type DraftLine = { id: number; productServiceId: string; description: string; qty: string; rate: string; amount: string; taxable: boolean; serviceDate?: string };

export const blankLine = (id: number): DraftLine => ({ id, productServiceId: "", description: "", qty: "", rate: "", amount: "", taxable: false, serviceDate: "" });

const cents = (value: string) => Math.round((Number(value) || 0) * 100);

/** Quantity times rate fills the amount whenever both are typed. */
export function withQtyRate(line: DraftLine, patch: Partial<DraftLine>): DraftLine {
  const next = { ...line, ...patch };
  if (("qty" in patch || "rate" in patch) && next.qty !== "" && next.rate !== "") next.amount = (cents(String(Number(next.qty) * Number(next.rate))) / 100).toFixed(2);
  return next;
}

/** The lines to save (those with an amount above zero). */
export function toDocumentLines(drafts: DraftLine[]): DocumentLine[] {
  return drafts
    .filter((line) => cents(line.amount) > 0)
    .map((line) => ({
      productServiceId: line.productServiceId || undefined,
      description: line.description.trim() || undefined,
      qty: Number(line.qty) > 0 ? Number(line.qty) : undefined,
      rate: line.rate !== "" && Number(line.rate) >= 0 ? Number(line.rate) : undefined,
      amount: cents(line.amount) / 100,
      taxable: line.taxable || undefined,
      serviceDate: line.serviceDate || undefined
    }));
}

/** Fills the drafts from a saved document; one entered with a single amount becomes one line. */
export function toDraftLines(saved: { lines?: DocumentLine[]; productServiceId?: string; amount: number } | undefined): DraftLine[] {
  if (!saved) return [blankLine(1), blankLine(2)];
  const lines = saved.lines ?? [{ productServiceId: saved.productServiceId, amount: saved.amount }];
  return lines.map((line, index) => ({
    id: index + 1,
    productServiceId: line.productServiceId ?? "",
    description: line.description ?? "",
    qty: line.qty === undefined ? "" : String(line.qty),
    rate: line.rate === undefined ? "" : String(line.rate),
    amount: line.amount.toFixed(2),
    taxable: Boolean(line.taxable),
    serviceDate: line.serviceDate ?? ""
  }));
}

/** A discount (percent of the subtotal, or a fixed amount) and a shipping fee, as an invoice can carry them. */
export type DraftAdjustments = { discount?: { type: "PERCENT" | "AMOUNT"; value: number }; shippingFee?: number };

/** Works the same as the API: tax is on the taxable lines less their share of the discount. */
export function draftTotals(drafts: DraftLine[], taxRate: string, adjustments: DraftAdjustments = {}): { subtotal: number; tax: number; total: number; discount: number; shipping: number } {
  const subtotal = drafts.reduce((sum, line) => sum + Math.max(0, cents(line.amount)), 0);
  const taxable = drafts.reduce((sum, line) => sum + (line.taxable ? Math.max(0, cents(line.amount)) : 0), 0);
  const d = adjustments.discount;
  const wanted = d ? (d.type === "PERCENT" ? Math.round((subtotal * d.value) / 100) : Math.round(d.value * 100)) : 0;
  const discount = Math.min(subtotal, Math.max(0, wanted));
  const taxableAfter = subtotal > 0 ? Math.round((taxable * (subtotal - discount)) / subtotal) : 0;
  const shipping = Math.max(0, Math.round((adjustments.shippingFee ?? 0) * 100));
  const tax = taxCents(taxableAfter, Number(taxRate) || 0);
  return { subtotal: subtotal / 100, tax: tax / 100, total: (subtotal - discount + shipping + tax) / 100, discount: discount / 100, shipping: shipping / 100 };
}

/** What "Copy to Invoice / Estimate" hands over from another form. */
/** `customer` is a customer's id or typed name, when the source knows one. */
export type CopiedDocument = { memo: string; amount: number; lines: DocumentLine[]; customer?: string };

export const COPY_TO_KEYS = { invoice: "newgl:invoice-copy:v1", estimate: "newgl:estimate-copy:v1" } as const;

/** Takes the copied draft, if one is waiting (it is used once). */
export function takeCopiedDocument(key: string): CopiedDocument | undefined {
  try {
    const stored = window.localStorage.getItem(key);
    if (!stored) return undefined;
    window.localStorage.removeItem(key);
    const draft = JSON.parse(stored) as { memo?: string; customer?: string; lines?: (Partial<DocumentLine> & { amount?: string | number })[] };
    // A duplicated invoice keeps each line's item, quantity and rate; a copy from another form has only text and an amount.
    const lines: DocumentLine[] = (draft.lines ?? []).map((l) => ({ description: l.description || undefined, amount: Number(l.amount) || 0, ...(l.productServiceId ? { productServiceId: l.productServiceId } : {}), ...(l.qty ? { qty: l.qty } : {}), ...(l.rate != null ? { rate: l.rate } : {}), ...(l.taxable ? { taxable: true } : {}) }));
    return lines.length ? { memo: draft.memo ?? "", amount: 0, lines, ...(draft.customer ? { customer: draft.customer } : {}) } : undefined;
  } catch {
    return undefined;
  }
}

/** The payment reference numbers kept on an invoice or bill, once each. */
export function paymentReferences(payments: { reference?: string }[] | undefined): string {
  return [...new Set((payments ?? []).map((p) => p.reference).filter(Boolean))].join(", ");
}
