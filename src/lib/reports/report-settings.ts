import type { RowMode } from "@/lib/accounting/profit-loss";

// What the Customize panel changes on a report (QuickBooks' Data and Visual tabs).

export type NegativeFormat = "minus" | "parens" | "trailing";
export type Align = "left" | "center" | "right";
export type Borders = "default" | "none" | "all";
export type TitleKey = "income" | "cogs" | "grossProfit" | "expenses" | "netOperating" | "otherIncome" | "otherExpenses" | "netOther" | "netIncome";

export const DEFAULT_TITLES: Record<TitleKey, string> = {
  income: "Income",
  cogs: "Cost of Goods Sold",
  grossProfit: "Gross Profit",
  expenses: "Expenses",
  netOperating: "Net Operating Income",
  otherIncome: "Other Income",
  otherExpenses: "Other Expenses",
  netOther: "Net Other Income",
  netIncome: "Net Income"
};

export type ReportSettings = {
  data: {
    /** Only transactions of one customer, vendor, class or location ("" = no filter). */
    filterBy: "" | "customer" | "vendor" | "class" | "location";
    filterValue: string;
    showRows: RowMode;
    showColumns: RowMode;
    divideBy1000: boolean;
    hideCurrency: boolean;
    negative: NegativeFormat;
    negativeRed: boolean;
    /** Decimal places: 0 rounds to whole numbers. */
    decimals: number;
    titles: Partial<Record<TitleKey, string>>;
  };
  visual: {
    companyName: boolean;
    reportTitle: boolean;
    reportPeriod: boolean;
    headerLayout: "company" | "title";
    headerAlign: Align;
    datePrepared: boolean;
    timePrepared: boolean;
    basis: boolean;
    footerAlign: Align;
    emptyCells: "blank" | "dash";
    totalColumn: boolean;
    bandedRows: boolean;
    borders: Borders;
  };
};

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  data: {
    filterBy: "",
    filterValue: "",
    showRows: "active",
    showColumns: "active",
    divideBy1000: false,
    hideCurrency: false,
    negative: "minus",
    negativeRed: false,
    decimals: 2,
    titles: {}
  },
  visual: {
    companyName: true,
    reportTitle: true,
    reportPeriod: true,
    headerLayout: "company",
    headerAlign: "center",
    datePrepared: true,
    timePrepared: true,
    basis: true,
    footerAlign: "center",
    emptyCells: "blank",
    totalColumn: true,
    bandedRows: true,
    borders: "default"
  }
};

export function sectionTitle(settings: ReportSettings, key: TitleKey): string {
  return settings.data.titles[key]?.trim() || DEFAULT_TITLES[key];
}

export type FormattedAmount = { text: string; negative: boolean };

/**
 * An amount as the report shows it. QuickBooks puts the currency symbol on totals only, and the rows are plain numbers.
 * `isTotal` is that distinction; a zero row amount is shown as an empty cell (blank or a dash).
 */
export function formatReportAmount(value: number, settings: ReportSettings, isTotal: boolean): FormattedAmount {
  const { data, visual } = settings;
  const scaled = data.divideBy1000 ? value / 1000 : value;
  const places = Math.max(0, Math.min(4, data.decimals));
  const rounded = Number(scaled.toFixed(places));
  if (rounded === 0 && !isTotal) return { text: visual.emptyCells === "dash" ? "-" : "", negative: false };
  const negative = rounded < 0;
  const digits = Math.abs(rounded).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
  const body = `${isTotal && !data.hideCurrency ? "$" : ""}${digits}`;
  if (!negative) return { text: body, negative: false };
  if (data.negative === "parens") return { text: `(${body})`, negative: true };
  if (data.negative === "trailing") return { text: `${body}-`, negative: true };
  return { text: `-${body}`, negative: true };
}

/** "Wednesday, December 9, 2026 10:34 AM GMT-04:00", with the date and time parts as the footer settings choose. */
export function preparedText(now: Date, parts: { date: boolean; time: boolean }): string {
  const out: string[] = [];
  if (parts.date) out.push(now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }));
  if (parts.time) {
    const offset = -now.getTimezoneOffset();
    const sign = offset >= 0 ? "+" : "-";
    const hh = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
    const mm = String(Math.abs(offset) % 60).padStart(2, "0");
    out.push(`${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} GMT${sign}${hh}:${mm}`);
  }
  return out.join(" ");
}
