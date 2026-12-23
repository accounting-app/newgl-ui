"use client";

import { useEffect, useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ALL_APPS_CATEGORIES } from "@/constants/apps";
import { DEFAULT_OPTIONS, loadOptions, saveOptions, type DisplayOptions, type ReportPreset } from "@/lib/display-options";

const SHORTCUTS: [string, string][] = [
  ["Ctrl/Cmd + Shift + D, or \\", "Reconcile and register: delete the highlighted row"],
  ["Ctrl/Cmd + Shift + U", "Register: unreconcile the highlighted row"],
  ["V", "Reconcile: void the highlighted row"],
  ["Shift + click", "Select a range of rows in lists, reconcile and the register"],
  ["Enter in the amount search", "Reconcile: jump to the next row with that amount"],
  // RIGHTTOOL #24 Keyboard Shortcuts
  ["Ctrl + Left / Right", "Reports: previous / next period"]
];

// RIGHTTOOL (no number) the Options page: RightTool-style settings that work in a web app
/** One place for the RightTool-style options that work in the web app: how it looks and a few behaviour switches. Saved in this browser. */
export function OptionsPage() {
  const [o, setO] = useState<DisplayOptions>(DEFAULT_OPTIONS);
  useEffect(() => setO(loadOptions()), []);
  const set = (patch: Partial<DisplayOptions>) => { const next = { ...o, ...patch }; setO(next); saveOptions(next); };
  const toggle = (key: "colorBlindNegatives" | "highContrast" | "skipDeleteConfirm" | "skipReconciledWarning" | "autoCloseNav" | "largeDrawers" | "landscapePrint" | "cleanCategories" | "largeMemo", label: string, hint: string) => (
    <label className="flex items-start gap-3 border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
      <input type="checkbox" className="mt-1" checked={o[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      <span><span className="block font-medium text-[var(--color-text-global)]">{label}</span><span className="text-[var(--color-text-primary)]">{hint}</span></span>
    </label>
  );
  return (
    <div className="max-w-3xl px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-1`}>Options</h1>
      <p className="mb-5 text-sm text-[var(--color-text-primary)]">These are saved in this browser only.</p>
      <h2 className="mb-2 text-base font-semibold text-[var(--color-text-global)]">Appearance</h2>
      <div className="border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
        <label className="mb-1 block font-medium text-[var(--color-text-global)]">Text size: {o.fontSize}%</label>
        <input type="range" min={80} max={150} step={5} value={o.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) })} className="w-64" aria-label="Text size" />
      </div>
      <div className="border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
        <label className="mb-1 block font-medium text-[var(--color-text-global)]">Left menu width: {o.sidebarWidth}px</label>
        <input type="range" min={72} max={120} step={4} value={o.sidebarWidth} onChange={(e) => set({ sidebarWidth: Number(e.target.value) })} className="w-64" aria-label="Left menu width" />
      </div>
      <div className="flex flex-wrap items-center gap-4 border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
        <span className="font-medium text-[var(--color-text-global)]">Button and link colour</span>
        <input type="color" aria-label="Custom colour" value={o.accent || "#003e30"} onChange={(e) => set({ accent: e.target.value })} />
        <button type="button" onClick={() => set({ accent: "" })} className="text-[var(--color-link-action)] hover:underline">Use default</button>
        <label className="flex items-center gap-2"><input type="checkbox" checked={o.blackWhite} onChange={(e) => set({ blackWhite: e.target.checked })} />Black and white (a custom colour wins over this)</label>
      </div>
      {toggle("colorBlindNegatives", "Colour-blind friendly negatives", "Negative amounts and errors show in orange instead of red.")}
      {toggle("highContrast", "Black text", "Darkens grey text for easier reading.")}
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Behaviour</h2>
      {toggle("skipDeleteConfirm", "Skip the confirmation on Delete", "Delete buttons act at once, without asking. Posting, voiding and other confirmations still ask.")}
      {toggle("skipReconciledWarning", "Skip the reconciled-transaction warning", "Changing a transaction you already reconciled saves at once, without asking \"Change anyway?\". Your reconciliation reports can go out of balance, so use this with care.")}
      {toggle("autoCloseNav", "Close the All apps menu after picking a page", "The sub menu on the left folds away as soon as you open a page, leaving more room.")}
      {toggle("largeDrawers", "Larger side panels", "Customer, vendor, invoice and other panels that slide in from the right open wider.")}
      {toggle("cleanCategories", "Clean category names in bank feeds", "Shows \"1234 Travel Expenses: Meals\" as \"1234 Meals\" in the bank transactions list.")}
      {toggle("largeMemo", "Larger memo box in bank feeds", "Makes the memo box on a bank transaction taller.")}
      {toggle("landscapePrint", "Print landscape by default", "Every print uses landscape pages.")}
      <div className="border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
        <label className="mb-1 block font-medium text-[var(--color-text-global)]">Default year for dates typed without a year</label>
        <input aria-label="Default year" inputMode="numeric" placeholder="this year" value={o.defaultYear || ""} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "").slice(0, 4)); set({ defaultYear: n >= 1900 ? n : 0 }); }} className="h-9 w-28 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" />
        <span className="ml-3 text-[var(--color-text-primary)]">For example, 3/5 becomes 3/5 of this year. Leave empty for the current year.</span>
      </div>
      <div className="border-b border-[var(--color-divider-tertiary)] py-3 text-sm"><label className="mb-1 block font-medium text-[var(--color-text-global)]">Word for voided entries' memo</label><input aria-label="Void memo word" maxLength={30} placeholder="VOIDED" value={o.voidLabel} onChange={(e) => set({ voidLabel: e.target.value })} className="h-9 w-48 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" /><span className="ml-3 text-[var(--color-text-primary)]">The memo of a voided entry starts with this word. Leave empty for VOIDED.</span></div>
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Printing</h2>
      <div className="grid grid-cols-2 gap-4 border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
        <label>Line at the top of printed forms<input aria-label="Print header" value={o.printHeader} onChange={(e) => set({ printHeader: e.target.value })} className="mt-1 h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" /></label>
        <label>Line at the bottom (for example payment terms)<input aria-label="Print footer" value={o.printFooter} onChange={(e) => set({ printFooter: e.target.value })} className="mt-1 h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" /></label>
      </div>
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Report presets</h2>
      <label className="flex items-start gap-3 border-b border-[var(--color-divider-tertiary)] py-3 text-sm"><input type="checkbox" className="mt-1" checked={o.reportPreset.enabled} onChange={(e) => set({ reportPreset: { ...o.reportPreset, enabled: e.target.checked } })} /><span><span className="block font-medium text-[var(--color-text-global)]">Open every Profit and Loss and Balance Sheet with these settings</span><span className="text-[var(--color-text-primary)]">Method, number format, rows and columns apply when a report opens. Dates, comparison and collapsed rows apply when you choose Run my report preset in the report's actions menu.</span></span></label>
      {o.reportPreset.enabled ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
          {([
            ["Accounting method", "method", [["cash", "Cash"], ["accrual", "Accrual"]]],
            ["Negative numbers", "negative", [["minus", "-100.00"], ["parens", "(100.00)"], ["trailing", "100.00-"]]],
            ["Rows", "showRows", [["active", "Active"], ["all", "All"], ["nonzero", "Non-zero"]]],
            ["Columns", "showColumns", [["active", "Active"], ["all", "All"], ["nonzero", "Non-zero"]]],
            ["Decimals", "decimals", [["2", "Cents (2)"], ["0", "Whole dollars"]]],
            ["Report dates", "period", [["", "Leave as is"], ["rolling_12", "Last 12 full months"], ["this_month", "This month"], ["last_month", "Last month"], ["this_quarter", "This quarter"], ["last_quarter", "Last quarter"], ["this_year", "This year"], ["last_year", "Last year"], ["this_year_to_date", "This year to date"]]],
            ["Report view", "density", [["compact", "Compact"], ["comfortable", "Comfortable"]]],
            ["Zoom", "zoom", [["80", "80%"], ["90", "90%"], ["100", "100%"], ["110", "110%"], ["125", "125%"]]],
            ["Compare to", "compareTo", [["none", "Nothing"], ["previous_period", "Previous period"], ["previous_year", "Previous year"], ["year_to_date", "Year to date"]]]
          ] as [string, keyof ReportPreset, [string, string][]][]).map(([label, key, choices]) => (
            <label key={key} className="flex items-center justify-between gap-3">{label}
              <select value={String(o.reportPreset[key])} onChange={(e) => set({ reportPreset: { ...o.reportPreset, [key]: key === "decimals" || key === "zoom" ? Number(e.target.value) : e.target.value } })} className="h-8 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2">{choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
          ))}
          <label className="col-span-2 flex items-center gap-3">Printable note<input aria-label="Printable note" value={o.reportPreset.note} onChange={(e) => set({ reportPreset: { ...o.reportPreset, note: e.target.value } })} placeholder="Put on a report that has no note yet" className="h-8 flex-1 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={o.reportPreset.drillOldestFirst} onChange={(e) => set({ reportPreset: { ...o.reportPreset, drillOldestFirst: e.target.checked } })} />Drill-downs: oldest first</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={o.reportPreset.drillDebitCredit} onChange={(e) => set({ reportPreset: { ...o.reportPreset, drillDebitCredit: e.target.checked } })} />Drill-downs: Debit and Credit columns</label>
          <span className="flex items-center gap-3">Drill-downs: leave out{(["date", "description", "ref"] as const).map((c) => <label key={c} className="flex items-center gap-1"><input type="checkbox" checked={o.reportPreset.drillHide.includes(c)} onChange={(e) => set({ reportPreset: { ...o.reportPreset, drillHide: e.target.checked ? [...o.reportPreset.drillHide, c] : o.reportPreset.drillHide.filter((x) => x !== c) } })} />{c === "ref" ? "Ref #" : c[0]!.toUpperCase() + c.slice(1)}</label>)}</span>
          <label className="col-span-2 flex items-center gap-3">Footnote (on screen only)<input aria-label="Report footnote" value={o.reportPreset.footnote} onChange={(e) => set({ reportPreset: { ...o.reportPreset, footnote: e.target.value } })} className="h-9 flex-1 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={o.reportPreset.sortTotalDesc} onChange={(e) => set({ reportPreset: { ...o.reportPreset, sortTotalDesc: e.target.checked } })} />Biggest accounts first</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={o.reportPreset.collapseRows} onChange={(e) => set({ reportPreset: { ...o.reportPreset, collapseRows: e.target.checked } })} />Start with rows collapsed</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={o.reportPreset.negativeRed} onChange={(e) => set({ reportPreset: { ...o.reportPreset, negativeRed: e.target.checked } })} />Negative numbers in red</label>
        </div>
      ) : null}
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Favourite pages</h2>
      <p className="mb-2 text-sm text-[var(--color-text-primary)]">Right-click on empty space in any page to jump to these. Tick the pages you want.</p>
      <div className="mb-6 grid max-h-72 grid-cols-2 gap-x-6 overflow-auto rounded border border-[var(--color-divider-tertiary)] p-3 text-sm">
        {ALL_APPS_CATEGORIES.flatMap((c) => c.items).filter((i) => !i.locked).map((i) => (
          <label key={i.href} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={o.favorites.includes(i.href)} onChange={(e) => set({ favorites: e.target.checked ? [...o.favorites, i.href] : o.favorites.filter((h) => h !== i.href) })} />{i.label}</label>
        ))}
      </div>
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Keyboard shortcuts</h2>
      <table className="mb-6 w-full text-sm"><tbody>{SHORTCUTS.map(([k, d]) => <tr key={k} className="border-b border-[var(--color-divider-tertiary)]"><td className="w-64 py-2 font-medium text-[var(--color-text-global)]">{k}</td><td className="py-2">{d}</td></tr>)}</tbody></table>
      <Button variant="secondary" onClick={() => set(DEFAULT_OPTIONS)}>Reset all options</Button>
    </div>
  );
}
