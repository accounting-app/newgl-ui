// The date choices QuickBooks offers in a report filter's Condition list ("This month to date", "Last 30 days", ...).
// Weeks start on Sunday and the fiscal year is the calendar year.

export const DATE_PRESETS: { value: string; label: string }[] = [
  { value: "all_dates", label: "All Dates" },
  { value: "custom", label: "Custom dates" },
  { value: "today", label: "Today" },
  { value: "this_week", label: "This week" },
  { value: "this_week_to_date", label: "This week to date" },
  { value: "this_fiscal_week", label: "This fiscal week" },
  { value: "this_month", label: "This month" },
  { value: "this_month_to_date", label: "This month to date" },
  { value: "this_quarter", label: "This quarter" },
  { value: "this_quarter_to_date", label: "This quarter to date" },
  { value: "this_year", label: "This year" },
  { value: "this_year_to_date", label: "This year to date" },
  { value: "this_year_to_last_month", label: "This year to last month" },
  { value: "this_fiscal_year", label: "This fiscal year" },
  { value: "this_fiscal_year_to_date", label: "This fiscal year to date" },
  { value: "this_fiscal_year_to_last_month", label: "This fiscal year to last month" },
  { value: "last_6_months", label: "Last 6 months" },
  { value: "yesterday", label: "Yesterday" },
  { value: "recent", label: "Recent" },
  { value: "last_week", label: "Last week" },
  { value: "last_week_to_date", label: "Last week to date" },
  { value: "last_week_to_today", label: "Last week to today" },
  { value: "last_month", label: "Last month" },
  { value: "last_month_to_date", label: "Last month to date" },
  { value: "last_month_to_today", label: "Last month to today" },
  { value: "last_quarter", label: "Last quarter" },
  { value: "last_quarter_to_date", label: "Last quarter to date" },
  { value: "last_quarter_to_today", label: "Last quarter to today" },
  { value: "last_year", label: "Last year" },
  { value: "last_year_to_date", label: "Last year to date" },
  { value: "last_year_to_today", label: "Last year to today" },
  { value: "last_fiscal_year", label: "Last fiscal year" },
  { value: "last_7_days", label: "Last 7 days" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "last_90_days", label: "Last 90 days" },
  { value: "last_12_months", label: "Last 12 months" },
  { value: "since_30_days_ago", label: "Since 30 days ago" },
  { value: "since_60_days_ago", label: "Since 60 days ago" },
  { value: "since_90_days_ago", label: "Since 90 days ago" },
  { value: "since_365_days_ago", label: "Since 365 days ago" },
  { value: "next_week", label: "Next week" },
  { value: "next_4_weeks", label: "Next 4 weeks" },
  { value: "next_month", label: "Next month" },
  { value: "next_quarter", label: "Next quarter" },
  { value: "next_year", label: "Next year" }
];

/** Comparisons offered after the presets, for a date field. */
export const DATE_COMPARISONS: { value: string; label: string }[] = [
  { value: "gt", label: "is greater than" },
  { value: "lt", label: "is less than" },
  { value: "gte", label: "is greater than or equals" },
  { value: "lte", label: "is less than or equals" },
  { value: "equals", label: "equals" },
  { value: "not_equals", label: "not equals" },
  { value: "is_empty", label: "is empty" },
  { value: "is_not_empty", label: "is not empty" }
];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (y: number, m: number, d: number) => new Date(y, m, d);

/** First and last day (YYYY-MM-DD) of a preset, as of `today`; null for All Dates, Custom dates and anything unknown. */
export function presetRange(preset: string, today: Date): { from: string; to: string } | null {
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();
  const t = day(y, m, d);
  const weekStart = (offsetWeeks: number) => day(y, m, d - t.getDay() + offsetWeeks * 7);
  const quarter = Math.floor(m / 3) * 3;
  const r = (from: Date, to: Date) => ({ from: iso(from), to: iso(to) });
  switch (preset) {
    case "today": return r(t, t);
    case "yesterday": return r(day(y, m, d - 1), day(y, m, d - 1));
    case "this_week": case "this_fiscal_week": return r(weekStart(0), day(y, m, d - t.getDay() + 6));
    case "this_week_to_date": return r(weekStart(0), t);
    case "last_week": return r(weekStart(-1), day(y, m, d - t.getDay() - 1));
    case "last_week_to_date": return r(weekStart(-1), day(y, m, d - 7));
    case "last_week_to_today": return r(weekStart(-1), t);
    case "next_week": return r(weekStart(1), day(y, m, d - t.getDay() + 13));
    case "next_4_weeks": return r(t, day(y, m, d + 28));
    case "this_month": return r(day(y, m, 1), day(y, m + 1, 0));
    case "this_month_to_date": return r(day(y, m, 1), t);
    case "last_month": return r(day(y, m - 1, 1), day(y, m, 0));
    case "last_month_to_date": return r(day(y, m - 1, 1), day(y, m - 1, Math.min(d, new Date(y, m, 0).getDate())));
    case "last_month_to_today": return r(day(y, m - 1, 1), t);
    case "next_month": return r(day(y, m + 1, 1), day(y, m + 2, 0));
    case "this_quarter": return r(day(y, quarter, 1), day(y, quarter + 3, 0));
    case "this_quarter_to_date": return r(day(y, quarter, 1), t);
    case "last_quarter": return r(day(y, quarter - 3, 1), day(y, quarter, 0));
    case "last_quarter_to_date": return r(day(y, quarter - 3, 1), day(y, m - 3, d));
    case "last_quarter_to_today": return r(day(y, quarter - 3, 1), t);
    case "next_quarter": return r(day(y, quarter + 3, 1), day(y, quarter + 6, 0));
    case "this_year": case "this_fiscal_year": return r(day(y, 0, 1), day(y, 11, 31));
    case "this_year_to_date": case "this_fiscal_year_to_date": return r(day(y, 0, 1), t);
    case "this_year_to_last_month": case "this_fiscal_year_to_last_month": return r(day(y, 0, 1), day(y, m, 0));
    case "last_year": case "last_fiscal_year": return r(day(y - 1, 0, 1), day(y - 1, 11, 31));
    case "last_year_to_date": return r(day(y - 1, 0, 1), day(y - 1, m, d));
    case "last_year_to_today": return r(day(y - 1, 0, 1), t);
    case "next_year": return r(day(y + 1, 0, 1), day(y + 1, 11, 31));
    case "last_6_months": return r(day(y, m - 6, d), t);
    case "last_12_months": return r(day(y, m - 12, d), t);
    case "recent": case "last_30_days": case "since_30_days_ago": return r(day(y, m, d - 30), t);
    case "last_7_days": return r(day(y, m, d - 7), t);
    case "last_90_days": case "since_90_days_ago": return r(day(y, m, d - 90), t);
    case "since_60_days_ago": return r(day(y, m, d - 60), t);
    case "since_365_days_ago": return r(day(y, m, d - 365), t);
    default: return null;
  }
}
