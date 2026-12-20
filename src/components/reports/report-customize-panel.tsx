"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Trash2, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { QBO_SPLIT_MAIN_BUTTON } from "@/components/ui/qbo-button-styles";
import {
  DEFAULT_REPORT_SETTINGS,
  DEFAULT_TITLES,
  type Align,
  type Borders,
  type NegativeFormat,
  type ReportSettings,
  type TitleKey
} from "@/lib/reports/report-settings";
import type { RowMode } from "@/lib/accounting/profit-loss";

// QuickBooks' Customize drawer: a Data tab (what is counted and how numbers are written) and a Visual tab
// (header, footer, cells, rows, gridlines). Nothing is applied until "Apply changes".

type Props = {
  settings: ReportSettings;
  customerNames: string[];
  vendorNames: string[];
  classNames?: string[];
  locationNames?: string[];
  /** Profit and Loss only: section titles can be renamed. */
  hasTitles: boolean;
  /** Profit and Loss only: the customer / vendor filter. */
  hasFilters: boolean;
  onApply: (settings: ReportSettings) => void;
  onClose: () => void;
};

const FIELD = "h-10 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-sm text-[var(--color-text-primary)]";
const TITLE_KEYS = Object.keys(DEFAULT_TITLES) as TitleKey[];

export function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="border-b border-[var(--color-divider-tertiary)] py-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex flex-1 items-center justify-between text-left text-base font-semibold text-[var(--color-text-global)]">
          {title}
          <ChevronDown className={`h-4 w-4 text-[var(--color-icon-secondary)] transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
        </button>
      </div>
      {open ? <div className="mt-3 flex flex-col gap-3 text-sm text-[var(--color-text-primary)]">{action}{children}</div> : null}
    </section>
  );
}

export function Radios<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[var(--color-icon-secondary)]">{label}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-1.5">
        {options.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-center gap-2">
            <input type="radio" name={label} checked={value === option.value} onChange={() => onChange(option.value)} className="h-4 w-4 accent-[var(--color-qbo-green)]" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--color-icon-secondary)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition-colors ${checked ? "bg-[var(--color-qbo-green)]" : "bg-[var(--color-divider-tertiary)]"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

const ROW_MODES: { value: RowMode; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "all", label: "All" },
  { value: "nonzero", label: "Non-zero" }
];
const ALIGNS: { value: Align; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" }
];

export function ReportCustomizePanel({ settings, customerNames, vendorNames, classNames = [], locationNames = [], hasTitles, hasFilters, onApply, onClose }: Props) {
  const [draft, setDraft] = useState(settings);
  const [tab, setTab] = useState<"data" | "visual">("data");
  const changed = JSON.stringify(draft) !== JSON.stringify(settings);
  const setData = (patch: Partial<ReportSettings["data"]>) => setDraft((d) => ({ ...d, data: { ...d.data, ...patch } }));
  const setVisual = (patch: Partial<ReportSettings["visual"]>) => setDraft((d) => ({ ...d, visual: { ...d.visual, ...patch } }));
  const { data, visual } = draft;
  const choices = { "": [], customer: customerNames, vendor: vendorNames, class: classNames, location: locationNames };
  const names = choices[data.filterBy];
  const filterLabel = { "": "", customer: "Customer", vendor: "Vendor", class: "Class", location: "Location" }[data.filterBy];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 print:hidden" onClick={onClose}>
      <aside role="dialog" aria-label="Customize" className="flex h-full w-full max-w-[560px] flex-col bg-[var(--color-container-background-primary)] shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative flex items-center justify-center px-6 py-4">
          <h2 className="text-base text-[var(--color-text-global)]">Customize</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-3 rounded p-1.5 text-[var(--color-icon-secondary)] hover:bg-[var(--color-container-background-secondary)]"><X className="h-5 w-5" /></button>
        </div>

        <div className="mx-6 grid grid-cols-2 rounded bg-[var(--color-container-background-secondary)] p-0.5" role="tablist">
          {(["data", "visual"] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded py-2 text-base capitalize ${tab === id ? "bg-[var(--color-container-background-primary)] text-[var(--color-text-global)] shadow-sm" : "text-[var(--color-icon-secondary)]"}`}>{id}</button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-4">
          {tab === "data" ? (
            <>
              {hasFilters ? <Group title="Filters" action={<div className="flex items-center justify-between text-[var(--color-icon-secondary)]"><span>Select your data filtering method</span><button type="button" onClick={() => setData({ filterBy: "", filterValue: "" })} className="font-medium text-[var(--color-qbo-link)] hover:underline">Clear all</button></div>}>
                <label className="flex flex-col gap-1.5">Filter by
                  <div className="flex items-center gap-3">
                    <select value={data.filterBy} onChange={(e) => setData({ filterBy: e.target.value as ReportSettings["data"]["filterBy"], filterValue: "" })} className={`${FIELD} flex-1`}>
                      <option value="">Select one</option>
                      <option value="customer">Customer</option>
                      <option value="vendor">Vendor</option>
                      <option value="class">Class</option>
                      <option value="location">Location</option>
                    </select>
                    <button type="button" aria-label="Remove filter" onClick={() => setData({ filterBy: "", filterValue: "" })} className="rounded p-1.5 text-[var(--color-icon-secondary)] hover:bg-[var(--color-container-background-secondary)]"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </label>
                {data.filterBy ? (
                  <label className="flex flex-col gap-1.5">{filterLabel}
                    <select value={data.filterValue} onChange={(e) => setData({ filterValue: e.target.value })} className={FIELD}>
                      <option value="">Select one</option>
                      {names.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                ) : null}
              </Group> : null}

              <Group title="Show non-zero or active">
                <Radios label="Show rows" value={data.showRows} options={ROW_MODES} onChange={(showRows) => setData({ showRows })} />
                <Radios label="Show columns" value={data.showColumns} options={ROW_MODES} onChange={(showColumns) => setData({ showColumns })} />
              </Group>

              <Group title="Number format" action={<div className="flex items-center justify-between text-[var(--color-icon-secondary)]"><span>Choose how to format your data</span><button type="button" onClick={() => setData({ divideBy1000: false, hideCurrency: false, negative: "minus", negativeRed: false, decimals: 2 })} className="font-medium text-[var(--color-qbo-link)] hover:underline">Clear all</button></div>}>
                <Checkbox label="Divide by 1000" checked={data.divideBy1000} onChange={(e) => setData({ divideBy1000: e.target.checked })} />
                <Checkbox label="Don’t show currency symbol" checked={data.hideCurrency} onChange={(e) => setData({ hideCurrency: e.target.checked })} />
                <div>
                  <p className="mb-1.5 text-[var(--color-icon-secondary)]">Negative numbers</p>
                  <div className="flex items-center gap-4">
                    <select aria-label="Negative numbers" value={data.negative} onChange={(e) => setData({ negative: e.target.value as NegativeFormat })} className={`${FIELD} w-32`}>
                      <option value="minus">-100</option>
                      <option value="parens">(100)</option>
                      <option value="trailing">100-</option>
                    </select>
                    <Checkbox label="Show in red" checked={data.negativeRed} onChange={(e) => setData({ negativeRed: e.target.checked })} />
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-[var(--color-icon-secondary)]">Decimals</p>
                  <div className="flex flex-col gap-2">
                    <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="decimals" checked={data.decimals === 0} onChange={() => setData({ decimals: 0 })} className="h-4 w-4 accent-[var(--color-qbo-green)]" />Round to the nearest whole number</label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name="decimals" checked={data.decimals > 0} onChange={() => setData({ decimals: 2 })} className="h-4 w-4 accent-[var(--color-qbo-green)]" />
                      Show decimals up to
                      <select aria-label="Decimal places" value={Math.max(1, data.decimals)} onChange={(e) => setData({ decimals: Number(e.target.value) })} className="h-9 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2">
                        {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      places
                    </label>
                  </div>
                </div>
              </Group>

              {hasTitles ? (
                <Group title="Edit section titles" action={<span className="text-[var(--color-icon-secondary)]">Enter custom titles for report sections.</span>}>
                  {TITLE_KEYS.map((key) => (
                    <label key={key} className="flex items-center justify-between gap-4">
                      <span>{DEFAULT_TITLES[key]}</span>
                      <input value={data.titles[key] ?? DEFAULT_TITLES[key]} onChange={(e) => setData({ titles: { ...data.titles, [key]: e.target.value } })} aria-label={`${DEFAULT_TITLES[key]} title`} className={`${FIELD} w-52`} />
                    </label>
                  ))}
                </Group>
              ) : null}
            </>
          ) : (
            <>
              <p className="py-3 text-[var(--color-icon-secondary)]">Change the format of this report</p>
              <Group title="Header">
                <Checkbox label="Company name" checked={visual.companyName} onChange={(e) => setVisual({ companyName: e.target.checked })} />
                <Checkbox label="Report title" checked={visual.reportTitle} onChange={(e) => setVisual({ reportTitle: e.target.checked })} />
                <Checkbox label="Report period" checked={visual.reportPeriod} onChange={(e) => setVisual({ reportPeriod: e.target.checked })} />
                <Radios label="Header layout" value={visual.headerLayout} options={[{ value: "company", label: "Company name first" }, { value: "title", label: "Report title first" }]} onChange={(headerLayout) => setVisual({ headerLayout })} />
                <Radios label="Alignment" value={visual.headerAlign} options={ALIGNS} onChange={(headerAlign) => setVisual({ headerAlign })} />
              </Group>
              <Group title="Footer" action={<span className="text-[var(--color-icon-secondary)]">Choose how to format your data</span>}>
                <Checkbox label="Date prepared" checked={visual.datePrepared} onChange={(e) => setVisual({ datePrepared: e.target.checked })} />
                <Checkbox label="Time prepared" checked={visual.timePrepared} onChange={(e) => setVisual({ timePrepared: e.target.checked })} />
                <Checkbox label="Report basis (cash vs. accrual)" checked={visual.basis} onChange={(e) => setVisual({ basis: e.target.checked })} />
                <Radios label="Alignment" value={visual.footerAlign} options={ALIGNS} onChange={(footerAlign) => setVisual({ footerAlign })} />
              </Group>
              <Group title="Cell settings">
                <Radios label="Show empty cells as" value={visual.emptyCells} options={[{ value: "dash", label: "Dash" }, { value: "blank", label: "Blank" }]} onChange={(emptyCells) => setVisual({ emptyCells })} />
              </Group>
              <Group title="Column settings">
                <Toggle label="Total" checked={visual.totalColumn} onChange={(totalColumn) => setVisual({ totalColumn })} />
              </Group>
              <Group title="Row settings">
                <Toggle label="Banded row color" checked={visual.bandedRows} onChange={(bandedRows) => setVisual({ bandedRows })} />
              </Group>
              <Group title="Gridlines">
                <label className="flex items-center justify-between">
                  <span className="text-[var(--color-icon-secondary)]">Report borders</span>
                  <select value={visual.borders} onChange={(e) => setVisual({ borders: e.target.value as Borders })} className={`${FIELD} w-40`}>
                    <option value="default">Default</option>
                    <option value="all">All lines</option>
                    <option value="none">None</option>
                  </select>
                </label>
              </Group>
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] px-6 py-4">
          <button type="button" onClick={onClose} className="px-2 text-base text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">Cancel</button>
          <div className="flex items-center gap-4">
            {changed ? <button type="button" onClick={() => setDraft(DEFAULT_REPORT_SETTINGS)} className="text-sm text-[var(--color-qbo-link)] hover:underline">Reset to default</button> : null}
            <button type="button" disabled={!changed} onClick={() => onApply(draft)} className={`${QBO_SPLIT_MAIN_BUTTON} rounded-md disabled:cursor-not-allowed disabled:opacity-50`}>Apply changes</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
