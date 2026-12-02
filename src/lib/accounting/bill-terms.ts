// Payment terms for a bill, as QuickBooks offers them. Picking one sets the due date.
export const BILL_TERMS = [
  { value: "RECEIPT", label: "Due on receipt", days: 0 },
  { value: "NET_15", label: "Net 15", days: 15 },
  { value: "NET_30", label: "Net 30", days: 30 },
  { value: "NET_60", label: "Net 60", days: 60 }
] as const;

/** Adds days to a YYYY-MM-DD date without any time-zone shift. Returns the input if it isn't a date. */
export function addDaysIso(iso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return date.toISOString().slice(0, 10);
}

/** Due date for a bill date and a terms value; undefined when the terms value isn't known. */
export function dueDateForTerms(billDate: string, terms: string): string | undefined {
  const term = BILL_TERMS.find((t) => t.value === terms);
  return term ? addDaysIso(billDate, term.days) : undefined;
}
