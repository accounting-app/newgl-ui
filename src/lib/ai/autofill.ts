export type ExtractedDocument = {
  vendor: string | null;
  documentNumber: string | null;
  date: string | null;
  dueDate: string | null;
  total: number | null;
  memo: string | null;
  lines: { description: string; amount: number }[];
};

export type AutofillFill = {
  vendorId?: string;
  /** The vendor name read from the file when it is not in the vendor list (nothing is created for it). */
  unknownVendor?: string;
  billDate?: string;
  dueDate?: string;
  documentNumber?: string;
  memo?: string;
  lines: { description: string; amount: string }[];
};

const normal = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Match by name ignoring case and punctuation; "Acme Supplies Inc" also matches "Acme Supplies". */
export function matchVendor(name: string | null, vendors: { id: string; name: string }[]): string | undefined {
  if (!name) return undefined;
  const wanted = normal(name);
  if (!wanted) return undefined;
  const exact = vendors.find((v) => normal(v.name) === wanted);
  if (exact) return exact.id;
  return vendors.find((v) => {
    const have = normal(v.name);
    return have.length >= 3 && (wanted.startsWith(have + " ") || have.startsWith(wanted + " "));
  })?.id;
}

/** What to put in the form. Never invents a category: lines come back without one for the user to choose. */
export function buildAutofill(doc: ExtractedDocument, vendors: { id: string; name: string }[]): AutofillFill {
  const vendorId = matchVendor(doc.vendor, vendors);
  const lines = doc.lines.length > 0
    ? doc.lines.map((l) => ({ description: l.description, amount: l.amount.toFixed(2) }))
    : doc.total !== null ? [{ description: doc.memo ?? "", amount: doc.total.toFixed(2) }] : [];
  return {
    ...(vendorId ? { vendorId } : doc.vendor ? { unknownVendor: doc.vendor } : {}),
    ...(doc.date ? { billDate: doc.date } : {}),
    ...(doc.dueDate ? { dueDate: doc.dueDate } : doc.date ? { dueDate: doc.date } : {}),
    ...(doc.documentNumber ? { documentNumber: doc.documentNumber } : {}),
    ...(doc.memo ? { memo: doc.memo } : {}),
    lines
  };
}

export const AUTOFILL_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const AUTOFILL_MAX_BYTES = 10 * 1024 * 1024;
