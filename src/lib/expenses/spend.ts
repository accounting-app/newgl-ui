// Spending figures for the Expenses overview: what was spent in a period, how that compares with the period
// before, and who or what it went to. Pure functions over expense entries so they can be tested.

export type SpendEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // negative for refunds and vendor credits
  payee: string;
  category: string;
};

export type SpendPeriod = "last-30" | "this-month" | "this-quarter" | "this-year" | "last-month" | "last-quarter" | "last-year";

export const SPEND_PERIOD_LABELS: Record<SpendPeriod, string> = {
  "last-30": "Last 30 days",
  "this-month": "This month",
  "this-quarter": "This quarter",
  "this-year": "This year",
  "last-month": "Last month",
  "last-quarter": "Last quarter",
  "last-year": "Last year"
};

export type DateRange = { from: string; to: string };

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Months are counted from 0 and may overflow into other years; day 0 means the last day of the month before. */
function utc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day));
}

function parts(today: string): [number, number, number] {
  const [year, month, day] = today.split("-").map(Number);
  return [year, month - 1, day];
}

function monthSpan(period: SpendPeriod): number {
  if (period.endsWith("year")) return 12;
  return period.endsWith("quarter") ? 3 : 1;
}

/** First month (0-11) and year of the calendar month, quarter or year the period names. */
function periodStart(period: SpendPeriod, today: string): { year: number; month: number } {
  const [year, month] = parts(today);
  const span = monthSpan(period);
  const current = month - (month % span);
  const start = utc(year, period.startsWith("last-") ? current - span : current, 1);
  return { year: start.getUTCFullYear(), month: start.getUTCMonth() };
}

/** The dates a period covers: "this ..." stops today, "last ..." is the whole calendar period. */
export function periodRange(period: SpendPeriod, today: string): DateRange {
  const [year, month, day] = parts(today);
  if (period === "last-30") return { from: iso(utc(year, month, day - 29)), to: today };
  const start = periodStart(period, today);
  const from = iso(utc(start.year, start.month, 1));
  return { from, to: period.startsWith("this-") ? today : iso(utc(start.year, start.month + monthSpan(period), 0)) };
}

/** What the period is compared with. A period still running is compared with the same number of days before. */
export function previousRange(period: SpendPeriod, today: string): DateRange {
  const current = periodRange(period, today);
  const [year, month, day] = parts(current.from);
  if (period === "last-30") return { from: iso(utc(year, month, day - 30)), to: iso(utc(year, month, day - 1)) };
  const span = monthSpan(period);
  const from = utc(year, month - span, 1);
  const end = utc(year, month, 0);
  if (period.startsWith("last-")) return { from: iso(from), to: iso(end) };
  const elapsed = (Date.parse(current.to) - Date.parse(current.from)) / 86_400_000;
  const sameDay = utc(from.getUTCFullYear(), from.getUTCMonth(), 1 + elapsed);
  return { from: iso(from), to: iso(sameDay < end ? sameDay : end) };
}

export function inRange(entries: SpendEntry[], range: DateRange): SpendEntry[] {
  return entries.filter((e) => e.date >= range.from && e.date <= range.to);
}

export function total(entries: SpendEntry[]): number {
  return Math.round(entries.reduce((sum, e) => sum + e.amount, 0) * 100) / 100;
}

/** "Up 100%" when there is something now and nothing before, as QuickBooks shows it; null when there is nothing to say. */
export function change(current: number, previous: number): { up: boolean; percent: number } | null {
  if (current === previous) return null;
  if (previous <= 0) return current > 0 ? { up: true, percent: 100 } : null;
  return { up: current > previous, percent: Math.round((Math.abs(current - previous) / previous) * 100) };
}

export type MonthSpend = { key: string; label: string; name: string; year: number; current: number; previous: number };

/** One row per month of the period, with the same month a year earlier beside it. */
export function monthlyComparison(entries: SpendEntry[], period: SpendPeriod, today: string): MonthSpend[] {
  const range = periodRange(period, today);
  const [year, month] = period === "last-30" ? parts(range.from) : [periodStart(period, today).year, periodStart(period, today).month];
  const count = period === "last-30" ? (range.from.slice(0, 7) === range.to.slice(0, 7) ? 1 : 2) : monthSpan(period);
  return Array.from({ length: count }, (_, i) => {
    const date = utc(year, month + i, 1);
    const key = iso(date).slice(0, 7);
    const lastYearKey = `${date.getUTCFullYear() - 1}${key.slice(4)}`;
    const inMonth = (prefix: string) => total(entries.filter((e) => e.date.startsWith(prefix) && e.date <= (prefix === key ? range.to : "9999")));
    const name = MONTH_NAMES[date.getUTCMonth()];
    return { key, label: name[0], name, year: date.getUTCFullYear(), current: inMonth(key), previous: inMonth(lastYearKey) };
  });
}

/** "December", "Q4 2026" or "2026", for the "Spending for ..." line. */
export function periodTitle(period: SpendPeriod, today: string): string {
  if (period === "last-30") return MONTH_NAMES[parts(today)[1]];
  const start = periodStart(period, today);
  if (period.endsWith("year")) return String(start.year);
  if (period.endsWith("quarter")) return `Q${start.month / 3 + 1} ${start.year}`;
  return MONTH_NAMES[start.month];
}

/** Totals per payee or category, biggest first; groups that net to nothing are left out. */
export function groupTotals(entries: SpendEntry[], by: "payee" | "category"): Array<{ name: string; amount: number }> {
  const groups = new Map<string, SpendEntry[]>();
  for (const entry of entries) {
    const name = entry[by] || (by === "payee" ? "No payee" : "Uncategorized");
    groups.set(name, [...(groups.get(name) ?? []), entry]);
  }
  return Array.from(groups, ([name, list]) => ({ name, amount: total(list) }))
    .filter((g) => g.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

/** A round number at or above the biggest bar, for the chart's top gridline. */
export function niceMax(value: number): number {
  if (value <= 0) return 100;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((step) => step * unit).find((candidate) => candidate >= value) ?? 10 * unit;
}
