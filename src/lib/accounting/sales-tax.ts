export type SalesTaxRate = { id: string; name: string; percent: number };

/** Tax on a subtotal, in cents, rounded to the nearest cent. */
export function taxCents(subtotalCents: number, percent: number): number {
  if (!(percent > 0) || subtotalCents <= 0) return 0;
  return Math.round((subtotalCents * percent) / 100);
}

/** A rate typed as "8.25" or "8.25%": a number above 0 and up to 100, or null. */
export function parsePercent(text: string): number | null {
  const value = Number(text.replace("%", "").trim());
  return Number.isFinite(value) && value > 0 && value <= 100 ? Math.round(value * 10000) / 10000 : null;
}

export const SALES_TAX_ACCOUNT_NAME = "Sales Tax Payable";
