// What may be saved as a bookmark: an address inside this app. The API applies the same rule.

import { REPORT_DEFAULT_COMPARE_TO, REPORT_DEFAULT_DISPLAY_COLUMNS_BY, REPORT_DEFAULT_PERIOD } from "@/constants/ui";

export function isAppPath(value: string): boolean {
  return /^\/(?!\/)[^\\\u0000-\u001f\u007f]*$/.test(value) && value.length <= 2000;
}

/** Accepts a path, or a full link to this app (pasted from the address bar). Anything else gives null. */
export function toAppPath(input: string, origin: string): string | null {
  const text = input.trim();
  if (origin && (text === origin || text.startsWith(`${origin}/`))) return toAppPath(text.slice(origin.length) || "/", "");
  return isAppPath(text) ? text : null;
}

// Values a screen adds to (or leaves out of) its own address without changing what is shown.
const REPORT_DEFAULTS = { accountingMethod: "cash", reportPeriod: REPORT_DEFAULT_PERIOD, displayColumnsBy: REPORT_DEFAULT_DISPLAY_COLUMNS_BY, compareTo: REPORT_DEFAULT_COMPARE_TO };
const SCREEN_DEFAULTS: Record<string, Record<string, string>> = {
  "/reports/profit-loss": REPORT_DEFAULTS,
  "/reports/balance-sheet": REPORT_DEFAULTS,
  "/all-apps/sales-get-paid/sales-transactions": { saleType: "all", status: "all", date: "d-30" }
};

function comparable(path: string): string {
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  for (const [name, value] of Object.entries(SCREEN_DEFAULTS[base] ?? {})) if (params.get(name) === value) params.delete(name);
  params.sort();
  return params.size ? `${base}?${params}` : base;
}

/** Whether two addresses show the same view, however their parameters are written. */
export function samePage(a: string, b: string): boolean {
  return comparable(a) === comparable(b);
}
