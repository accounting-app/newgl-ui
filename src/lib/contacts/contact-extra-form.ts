// The parts of the customer and vendor panels that come from the shared contact backend: the opening balance
// (with its "as of" date) and the values of the company's custom fields.

export type ContactExtraForm = {
  openingBalance: string;
  /** yyyy-mm-dd; empty until the user picks one (the server then uses today). */
  openingBalanceDate: string;
  /** Custom field values by field id. */
  customValues: Record<string, string>;
};

export type ContactExtraSource = { openingBalance?: number; openingBalanceDate?: string; customValues?: Record<string, string> };

export const emptyContactExtraForm = (): ContactExtraForm => ({ openingBalance: "", openingBalanceDate: "", customValues: {} });

export function contactExtraFormFrom(contact: ContactExtraSource): ContactExtraForm {
  return {
    openingBalance: contact.openingBalance === undefined ? "" : String(contact.openingBalance),
    openingBalanceDate: contact.openingBalanceDate ?? "",
    customValues: { ...(contact.customValues ?? {}) }
  };
}

/** The typed amount, or null when it is empty or not a positive number. */
export function parseOpeningBalance(text: string): number | null {
  const value = Number(text.replace(/[$,\s]/g, ""));
  return text.trim() !== "" && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

export type ContactExtraBody = { openingBalance?: number; openingBalanceDate?: string; customValues?: Record<string, string> };

/** What a new contact sends: only what was filled in. */
export function contactExtraInput(form: ContactExtraForm): ContactExtraBody {
  const body: ContactExtraBody = {};
  const amount = parseOpeningBalance(form.openingBalance);
  if (amount !== null) {
    body.openingBalance = amount;
    if (form.openingBalanceDate) body.openingBalanceDate = form.openingBalanceDate;
  }
  const values = Object.fromEntries(Object.entries(form.customValues).filter(([, value]) => value.trim() !== "").map(([id, value]) => [id, value.trim()]));
  if (Object.keys(values).length > 0) body.customValues = values;
  return body;
}

/** What an edit sends: only what changed. A cleared amount is null; a cleared custom value is an empty string. */
export function contactExtraPatch(original: ContactExtraForm, form: ContactExtraForm): { openingBalance?: number | null; openingBalanceDate?: string | null; customValues?: Record<string, string> } {
  const patch: { openingBalance?: number | null; openingBalanceDate?: string | null; customValues?: Record<string, string> } = {};
  const before = parseOpeningBalance(original.openingBalance);
  const after = parseOpeningBalance(form.openingBalance);
  if (after !== before) patch.openingBalance = after;
  if (form.openingBalanceDate !== original.openingBalanceDate && (after !== null || before !== null)) patch.openingBalanceDate = form.openingBalanceDate || null;
  const changed: Record<string, string> = {};
  for (const id of new Set([...Object.keys(original.customValues), ...Object.keys(form.customValues)])) {
    const was = (original.customValues[id] ?? "").trim();
    const now = (form.customValues[id] ?? "").trim();
    if (was !== now) changed[id] = now;
  }
  if (Object.keys(changed).length > 0) patch.customValues = changed;
  return patch;
}
