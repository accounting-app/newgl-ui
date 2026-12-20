import { DATE_COMPARISONS, DATE_PRESETS, presetRange } from "@/lib/reports/date-presets";
import { DEFAULT_REPORT_SETTINGS, formatReportAmount, type Align, type NegativeFormat, type ReportSettings } from "@/lib/reports/report-settings";

// Shared model for QuickBooks' flat "list" reports (Product/Service List, and the same shape for other lists):
// choose and order columns, filter rows, sort, and write numbers as Customize says.

/** What a filter on a column offers: text-like names (with sub-items), Yes/No, or a date. */
export type FilterKind = "item" | "boolean" | "date";

export type ListColumn<T> = {
  key: string;
  label: string;
  /** Right-aligned and written with the number format. */
  numeric?: boolean;
  /** Cell value: a number for numeric columns, text otherwise (dates as YYYY-MM-DD). */
  get: (row: T) => string | number;
  /** Listed under "Filter by" in Customize; the kind decides the Condition list and the Value box. */
  filter?: { kind: FilterKind; /** Values to pick from (Yes/No, or the item names). */ options?: string[] };
};

/** One condition. `op` is a text/boolean/date operator, or "preset:<name>" for a date range like "preset:this_month". */
export type FilterCondition = { op: string; value: string; /** End of a Custom dates range. */ value2?: string };
/** One filter: a column and one or more conditions on it (any of them may match). Separate filters must all match. */
export type ListFilter = { field: string; conditions: FilterCondition[] };

const WORD_OPS = [
  { value: "equals", label: "equals" },
  { value: "not_equals", label: "not equals" },
  { value: "is_empty", label: "is empty" },
  { value: "is_not_empty", label: "is not empty" }
];
/** The Condition list for a kind of filter, in QuickBooks' order. */
export function conditionOptions(kind: FilterKind): { value: string; label: string }[] {
  if (kind === "boolean") return WORD_OPS.slice(0, 2);
  if (kind === "item") return [...WORD_OPS, { value: "equals_sub", label: "equals including sub-product/service" }, { value: "not_equals_sub", label: "not equals including sub-product/service" }];
  return [...DATE_PRESETS.map((p) => ({ value: `preset:${p.value}`, label: p.label })), ...DATE_COMPARISONS];
}
/** Does this condition need a Value box (and a second one for Custom dates)? */
export function conditionNeedsValue(op: string): "none" | "one" | "range" {
  if (op === "is_empty" || op === "is_not_empty" || (op.startsWith("preset:") && op !== "preset:custom")) return "none";
  return op === "preset:custom" ? "range" : "one";
}
export function newCondition(kind: FilterKind): FilterCondition {
  void kind;
  return { op: "equals", value: "" };
}

export type BorderStyle = "default" | "none" | "horizontal" | "vertical" | "inner" | "outer" | "horizontal_outer" | "vertical_outer";
export const BORDER_OPTIONS: { value: BorderStyle; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "none", label: "No borders" },
  { value: "horizontal", label: "Horizontal borders" },
  { value: "vertical", label: "Vertical borders" },
  { value: "inner", label: "Inner borders" },
  { value: "outer", label: "Outer borders" },
  { value: "horizontal_outer", label: "Horizontal and outer borders" },
  { value: "vertical_outer", label: "Vertical and outer borders" }
];

export type ListReportSettings = {
  filters: ListFilter[];
  /** Every column in display order, with whether it is shown. */
  columns: { key: string; on: boolean }[];
  divideBy1000: boolean;
  hideCurrency: boolean;
  negative: NegativeFormat;
  negativeRed: boolean;
  decimals: number;
  header: { companyName: boolean; reportTitle: boolean; layout: "company" | "title"; align: Align };
  footer: { date: boolean; time: boolean; align: Align };
  emptyCells: "blank" | "dash";
  banded: boolean;
  borders: BorderStyle;
};

export function defaultListSettings<T>(columns: ListColumn<T>[], shown: string[], filters: ListFilter[] = []): ListReportSettings {
  return {
    filters,
    columns: [...shown.map((key) => ({ key, on: true })), ...columns.filter((c) => !shown.includes(c.key)).map((c) => ({ key: c.key, on: false }))],
    divideBy1000: false,
    hideCurrency: false,
    negative: "minus",
    negativeRed: false,
    decimals: 2,
    header: { companyName: true, reportTitle: true, layout: "company", align: "center" },
    footer: { date: true, time: true, align: "center" },
    emptyCells: "blank",
    banded: false,
    borders: "default"
  };
}

/** Saved versions from before a column existed still work: unknown keys are dropped, new columns are added off. */
export function normalizeListSettings<T>(saved: ListReportSettings, columns: ListColumn<T>[], fallback: ListReportSettings): ListReportSettings {
  const known = new Set(columns.map((c) => c.key));
  const kept = (saved.columns ?? []).filter((c) => known.has(c.key));
  const missing = columns.filter((c) => !kept.some((k) => k.key === c.key)).map((c) => ({ key: c.key, on: false }));
  return { ...fallback, ...saved, header: { ...fallback.header, ...saved.header }, footer: { ...fallback.footer, ...saved.footer }, columns: [...kept, ...missing], filters: (saved.filters ?? []).filter((f) => known.has(f.field)) };
}

function conditionMatches(cell: string, kind: FilterKind, { op, value, value2 }: FilterCondition, today: Date): boolean {
  if (op === "is_empty") return cell.trim() === "";
  if (op === "is_not_empty") return cell.trim() !== "";
  if (kind === "date") {
    const date = cell.slice(0, 10);
    if (op.startsWith("preset:")) {
      const preset = op.slice(7);
      if (preset === "all_dates") return true;
      const range = preset === "custom" ? { from: value, to: value2 ?? "" } : presetRange(preset, today);
      if (!range) return true;
      return date !== "" && (!range.from || date >= range.from) && (!range.to || date <= range.to);
    }
    if (!value) return true;
    if (op === "gt") return date > value;
    if (op === "lt") return date !== "" && date < value;
    if (op === "gte") return date >= value;
    if (op === "lte") return date !== "" && date <= value;
    return op === "equals" ? date === value : date !== value;
  }
  if (!value.trim()) return true;
  const left = cell.trim().toLowerCase();
  const right = value.trim().toLowerCase();
  const sub = left.startsWith(`${right}:`);
  if (op === "equals") return left === right;
  if (op === "not_equals") return left !== right;
  if (op === "equals_sub") return left === right || sub;
  if (op === "not_equals_sub") return left !== right && !sub;
  return true;
}

function matches<T>(row: T, filter: ListFilter, columns: ListColumn<T>[], today: Date): boolean {
  const column = columns.find((c) => c.key === filter.field);
  if (!column?.filter) return true;
  // A condition that still needs its value is ignored, so a half-made filter doesn't empty the report.
  const active = filter.conditions.filter((c) => conditionNeedsValue(c.op) === "none" || c.value.trim() !== "" || c.op === "preset:custom");
  if (active.length === 0) return true;
  const cell = String(column.get(row) ?? "");
  return active.some((c) => conditionMatches(cell, column.filter!.kind, c, today));
}

export function filterRows<T>(rows: T[], filters: ListFilter[], columns: ListColumn<T>[], today = new Date()): T[] {
  return rows.filter((row) => filters.every((f) => matches(row, f, columns, today)));
}

export function sortRows<T>(rows: T[], key: string | null, dir: "asc" | "desc", columns: ListColumn<T>[]): T[] {
  const column = columns.find((c) => c.key === key);
  if (!column) return rows;
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = column.get(a);
    const y = column.get(b);
    return sign * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { sensitivity: "base", numeric: true }));
  });
}

/** The number-format part of the settings, in the shape formatReportAmount reads. */
export function asReportSettings(settings: ListReportSettings): ReportSettings {
  return {
    data: { ...DEFAULT_REPORT_SETTINGS.data, divideBy1000: settings.divideBy1000, hideCurrency: settings.hideCurrency, negative: settings.negative, negativeRed: settings.negativeRed, decimals: settings.decimals },
    visual: { ...DEFAULT_REPORT_SETTINGS.visual, emptyCells: settings.emptyCells }
  };
}

/** Text of a cell as the report shows it. */
export function cellText<T>(row: T, column: ListColumn<T>, settings: ListReportSettings): { text: string; negative: boolean } {
  const value = column.get(row);
  if (!column.numeric) return { text: String(value ?? ""), negative: false };
  if (value === "" || value === undefined) return { text: settings.emptyCells === "dash" ? "-" : "", negative: false };
  return formatReportAmount(Number(value), asReportSettings(settings), false);
}

export function visibleColumns<T>(columns: ListColumn<T>[], settings: ListReportSettings): ListColumn<T>[] {
  return settings.columns.filter((c) => c.on).map((c) => columns.find((col) => col.key === c.key)).filter((c): c is ListColumn<T> => Boolean(c));
}

/** Row spacing names from QuickBooks' "Compact | 100%" menu. */
export type ListDensity = "compact" | "normal" | "cozy" | "comfort";
export const DENSITY_LABEL: Record<ListDensity, string> = { compact: "Compact", normal: "Normal", cozy: "Cozy", comfort: "Comfort" };
export const DENSITY_PAD: Record<ListDensity, string> = { compact: "py-1", normal: "py-1.5", cozy: "py-2.5", comfort: "py-3.5" };
export const ZOOMS = [75, 90, 100, 125, 150];
