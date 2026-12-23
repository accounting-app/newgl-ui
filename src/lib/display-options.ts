// RightTool options we can honour without an extension: appearance and a few behaviour switches. Saved in this browser.
export type DisplayOptions = {
  // RIGHTTOOL #6 RT Font Size Modifier
  fontSize: number; // percent of normal
  // RIGHTTOOL #63 Color Blind Negatives
  colorBlindNegatives: boolean; // negatives in orange instead of red
  highContrast: boolean; // black text
  skipDeleteConfirm: boolean; // RightTool-style switch (not one of the numbered features): Delete acts at once
  /** Saving a change to a reconciled transaction no longer asks "Change anyway?". */
  // RIGHTTOOL #187 Skip Confirmation when Saving Transactions
  skipReconciledWarning: boolean;
  /** The All apps sub menu folds away after you pick a page. */
  // RIGHTTOOL #4 Auto-Close Left Nav
  autoCloseNav: boolean;
  /** Side panels (customer, vendor, invoice and others) open wider. */
  // RIGHTTOOL #90 Larger Drawers
  largeDrawers: boolean;
  // RIGHTTOOL #102 Default Print Reports in Landscape
  landscapePrint: boolean; // reports print landscape by default
  // RIGHTTOOL #21 RT Sidebar Size
  sidebarWidth: number; // left rail width in px
  // RIGHTTOOL #245 Custom Color for RT Features
  accent: string; // "" = default, else a #rrggbb colour for buttons and highlights
  // RIGHTTOOL #56 Black/White Color Scheme
  blackWhite: boolean; // black and white buttons
  // RIGHTTOOL #61 Custom Default Year
  defaultYear: number; // 0 = current year, used when a date is typed without a year
  /** RightTool report presets: defaults every summary report opens with. */
  reportPreset: ReportPreset;
  /** RightTool custom prints: a line added at the top and bottom of everything printed from forms. */
  /** Word the void memo starts with instead of VOIDED. */
  // RIGHTTOOL #116 Custom Void Memo Automation Name
  voidLabel: string;
  /** Taller memo box in the bank feed. */
  // RIGHTTOOL #19 Larger Account/Memo Boxes
  largeMemo: boolean;
  // RIGHTTOOL #44 RightTool Custom Prints
  printHeader: string;
  printFooter: string;
  // RIGHTTOOL #150 Clean Category Names
  cleanCategories: boolean; // "1234 Travel: Meals" shows as "1234 Meals" in bank feeds
  // RIGHTTOOL #255 Show Favorites in Right Click Menu
  favorites: string[]; // menu page links shown in the right-click menu
};
// RIGHTTOOL #47 Report Preset Button
export type ReportPreset = {
  enabled: boolean;
  // RIGHTTOOL #33 Preset Cash Basis (Reports with Cash/Accrual)
  method: "cash" | "accrual";
  // RIGHTTOOL #29 Preset Red Negatives (Supported Financial Reports)
  negativeRed: boolean;
  negative: "minus" | "parens" | "trailing";
  // RIGHTTOOL #131 Preset Display Columns (Supported Summary Reports)
  // RIGHTTOOL #34 Preset Non-Zero Rows & Columns (Supported Summary Reports)
  showRows: "active" | "all" | "nonzero";
  showColumns: "active" | "all" | "nonzero";
  decimals: 0 | 2;
  // RIGHTTOOL #50 Preset Collapse Rows (Grouped Reports)
  collapseRows: boolean;
  // RIGHTTOOL #51 Preset Sort Total Descending (Summary Reports with Total)
  sortTotalDesc: boolean;
  /** "" = leave the report's own dates. */
  // RIGHTTOOL #130 Rolling Months
  /** "" = leave the report's own dates; "rolling_12" = the last 12 full months. */
  // RIGHTTOOL #45 Preset Report Date (Reports with a Report Period)
  // RIGHTTOOL #86 Preset Year-to-Date (Profit & Loss Only)
  period: "" | "rolling_12" | "this_month" | "last_month" | "this_quarter" | "last_quarter" | "this_year" | "last_year" | "this_year_to_date";
  // RIGHTTOOL #52 Preset Prior Period (Profit & Loss Only)
  // RIGHTTOOL #53 Preset Prior Period (Balance Sheet Only)
  compareTo: "none" | "previous_period" | "previous_year" | "year_to_date";
  // RIGHTTOOL #412 Preset View (Modern Summary & Detail)
  density: "compact" | "comfortable";
  // RIGHTTOOL #413 Preset Zoom (Modern Summary & Detail)
  zoom: number;
  // RIGHTTOOL #77 Preset Printable Note (Reports with Notes)
  /** Printable note put on a report that has none yet. */
  note: string;
  // RIGHTTOOL #290 Drilldown Preset
  /** Drill-down: oldest first, and columns to leave out. */
  // RIGHTTOOL #165 Preset Sort Date Ascending (Classic & Modern Detail Reports)
  drillOldestFirst: boolean;
  /** Drill-down shows Debit and Credit columns instead of Amount. */
  // RIGHTTOOL #54 Add Debit/Credit Columns (Modern Balance Sheet; Classic Detail Reports)
  drillDebitCredit: boolean;
  // RIGHTTOOL #418 Exclude From Drilldown
  drillHide: ("date" | "description" | "ref")[];
  // RIGHTTOOL #49 Preset Internal Footnote (Not Modern Reports)
  /** A line shown at the bottom of every report on screen only (never printed). */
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
  // RIGHTTOOL #246 Pick Your RT Color
  const colour = /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : o.blackWhite ? "#000000" : "";
  for (const v of ["--color-qbo-green", "--color-qbo-green-hover", "--color-qbo-green-text", "--color-qbo-green-border", "--color-link-action"]) {
    if (colour) root.style.setProperty(v, colour); else root.style.removeProperty(v);
  }
  // RIGHTTOOL #102 Default Print Reports in Landscape
  document.getElementById("newgl-landscape")?.remove();
  if (o.landscapePrint) {
    const style = document.createElement("style");
    style.id = "newgl-landscape";
    style.textContent = "@page { size: landscape; }";
    document.head.append(style);
  }
}
