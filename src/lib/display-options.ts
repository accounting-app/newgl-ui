// RightTool options we can honour without an extension: appearance and a few behaviour switches. Saved in this browser.
export type DisplayOptions = {
  fontSize: number; // percent of normal
  colorBlindNegatives: boolean; // negatives in orange instead of red
  highContrast: boolean; // black text
  skipDeleteConfirm: boolean; // RT 17: Delete acts at once
  /** RT 187: saving a change to a reconciled transaction no longer asks "Change anyway?". */
  skipReconciledWarning: boolean;
  /** RT 4: the All apps sub menu folds away after you pick a page. */
  autoCloseNav: boolean;
  /** RT 90: side panels (customer, vendor, invoice and others) open wider. */
  largeDrawers: boolean;
  landscapePrint: boolean; // reports print landscape by default
  sidebarWidth: number; // left rail width in px
  accent: string; // "" = default, else a #rrggbb colour for buttons and highlights
  blackWhite: boolean; // black and white buttons
  defaultYear: number; // 0 = current year, used when a date is typed without a year
  /** RightTool report presets: defaults every summary report opens with. */
  reportPreset: ReportPreset;
  /** RightTool custom prints: a line added at the top and bottom of everything printed from forms. */
  /** Word the void memo starts with instead of VOIDED. */
  voidLabel: string;
  /** Taller memo box in the bank feed. */
  largeMemo: boolean;
  printHeader: string;
  printFooter: string;
  cleanCategories: boolean; // "1234 Travel: Meals" shows as "1234 Meals" in bank feeds
  favorites: string[]; // menu page links shown in the right-click menu
};
export type ReportPreset = {
  enabled: boolean;
  method: "cash" | "accrual";
  negativeRed: boolean;
  negative: "minus" | "parens" | "trailing";
  showRows: "active" | "all" | "nonzero";
  showColumns: "active" | "all" | "nonzero";
  decimals: 0 | 2;
  collapseRows: boolean;
  sortTotalDesc: boolean;
  /** "" = leave the report's own dates. */
  /** "" = leave the report's own dates; "rolling_12" = the last 12 full months. */
  period: "" | "rolling_12" | "this_month" | "last_month" | "this_quarter" | "last_quarter" | "this_year" | "last_year" | "this_year_to_date";
  compareTo: "none" | "previous_period" | "previous_year" | "year_to_date";
  density: "compact" | "comfortable";
  zoom: number;
  /** Printable note put on a report that has none yet. */
  note: string;
  /** Drill-down: oldest first, and columns to leave out. */
  drillOldestFirst: boolean;
  /** Drill-down shows Debit and Credit columns instead of Amount. */
  drillDebitCredit: boolean;
  drillHide: ("date" | "description" | "ref")[];
  /** RT 49: a line shown at the bottom of every report on screen only (never printed). */
  footnote: string;
};
export const DEFAULT_REPORT_PRESET: ReportPreset = { enabled: false, method: "cash", negativeRed: false, negative: "minus", showRows: "active", showColumns: "active", decimals: 2, collapseRows: false, sortTotalDesc: false, period: "", compareTo: "none", density: "compact", zoom: 100, note: "", drillOldestFirst: false, drillDebitCredit: false, drillHide: [], footnote: "" };

export const DEFAULT_OPTIONS: DisplayOptions = { fontSize: 100, colorBlindNegatives: false, highContrast: false, skipDeleteConfirm: false, skipReconciledWarning: false, autoCloseNav: false, largeDrawers: false, landscapePrint: false, sidebarWidth: 72, accent: "", blackWhite: false, defaultYear: 0, voidLabel: "", largeMemo: false, printHeader: "", printFooter: "", cleanCategories: false, reportPreset: DEFAULT_REPORT_PRESET, favorites: [] };
const KEY = "newgl:display-options:v1";
export const OPTIONS_EVENT = "newgl:display-options";

export function loadOptions(): DisplayOptions {
  if (typeof window === "undefined") return DEFAULT_OPTIONS;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<DisplayOptions>;
    const size = Number(raw.fontSize);
    return { ...DEFAULT_OPTIONS, ...raw, fontSize: Number.isFinite(size) ? Math.min(150, Math.max(80, size)) : 100, favorites: Array.isArray(raw.favorites) ? raw.favorites : [], reportPreset: { ...DEFAULT_REPORT_PRESET, ...(raw.reportPreset ?? {}) } };
  } catch {
    return DEFAULT_OPTIONS;
  }
}
export function saveOptions(o: DisplayOptions) {
  window.localStorage.setItem(KEY, JSON.stringify(o));
  window.dispatchEvent(new Event(OPTIONS_EVENT));
}
export function applyOptions(o: DisplayOptions) {
  const root = document.documentElement;
  root.style.fontSize = o.fontSize === 100 ? "" : `${o.fontSize}%`;
  root.toggleAttribute("data-cb-negatives", o.colorBlindNegatives);
  root.toggleAttribute("data-high-contrast", o.highContrast);
  root.toggleAttribute("data-large-drawers", o.largeDrawers);
  root.style.setProperty("--rail-width", `${o.sidebarWidth}px`);
  const colour = /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : o.blackWhite ? "#000000" : "";
  for (const v of ["--color-qbo-green", "--color-qbo-green-hover", "--color-qbo-green-text", "--color-qbo-green-border", "--color-link-action"]) {
    if (colour) root.style.setProperty(v, colour); else root.style.removeProperty(v);
  }
  document.getElementById("newgl-landscape")?.remove();
  if (o.landscapePrint) {
    const style = document.createElement("style");
    style.id = "newgl-landscape";
    style.textContent = "@page { size: landscape; }";
    document.head.append(style);
  }
}
