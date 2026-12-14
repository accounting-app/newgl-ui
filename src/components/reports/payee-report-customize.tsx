"use client";

import { X } from "lucide-react";
import type { NegativeFormat, ReportSettings } from "@/lib/reports/report-settings";

const FIELD = "h-10 w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-sm";

/** Customize for the one-customer / one-vendor Profit and Loss: how numbers are written and what the header shows. */
export function PayeeReportCustomize({ settings, onChange, onClose }: { settings: ReportSettings; onChange: (next: ReportSettings) => void; onClose: () => void }) {
  const { data, visual } = settings;
  const check = (label: string, checked: boolean, toggle: (on: boolean) => void) => (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(event) => toggle(event.target.checked)} className="h-4 w-4 accent-[var(--color-ui-primary)]" />
      {label}
    </label>
  );
  const setData = (patch: Partial<ReportSettings["data"]>) => onChange({ ...settings, data: { ...data, ...patch } });
  const setVisual = (patch: Partial<ReportSettings["visual"]>) => onChange({ ...settings, visual: { ...visual, ...patch } });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 print:hidden" onClick={onClose}>
      <aside role="dialog" aria-label="Customize" onClick={(event) => event.stopPropagation()} className="flex h-full w-full max-w-[380px] flex-col gap-3 overflow-y-auto bg-[var(--color-container-background-primary)] p-6 text-sm shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--color-text-global)]">Customize</h2>
          <button type="button" aria-label="Close" onClick={onClose}><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <p className="font-semibold text-[var(--color-text-global)]">Number format</p>
        {check("Divide by 1000", data.divideBy1000, (divideBy1000) => setData({ divideBy1000 }))}
        {check("Don’t show currency symbol", data.hideCurrency, (hideCurrency) => setData({ hideCurrency }))}
        {check("Show whole numbers", data.decimals === 0, (whole) => setData({ decimals: whole ? 0 : 2 }))}
        <label>
          <span className="mb-1 block">Negative numbers</span>
          <select value={data.negative} onChange={(event) => setData({ negative: event.target.value as NegativeFormat })} className={FIELD}>
            <option value="minus">-100</option>
            <option value="parens">(100)</option>
            <option value="trailing">100-</option>
          </select>
        </label>
        <p className="mt-3 font-semibold text-[var(--color-text-global)]">Header</p>
        {check("Company name", visual.companyName, (companyName) => setVisual({ companyName }))}
        {check("Report title", visual.reportTitle, (reportTitle) => setVisual({ reportTitle }))}
        {check("Report period", visual.reportPeriod, (reportPeriod) => setVisual({ reportPeriod }))}
      </aside>
    </div>
  );
}
