"use client";

import { useState } from "react";
import { GripVertical, Trash2, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { QBO_SPLIT_MAIN_BUTTON } from "@/components/ui/qbo-button-styles";
import { Group, Radios, Toggle } from "@/components/reports/report-customize-panel";
import { FilterDropdown } from "@/components/reports/filter-dropdown";
import { BORDER_OPTIONS, conditionNeedsValue, conditionOptions, newCondition, type BorderStyle, type FilterCondition, type ListColumn, type ListFilter, type ListReportSettings } from "@/lib/reports/list-report";
import type { Align, NegativeFormat } from "@/lib/reports/report-settings";

const FIELD = "h-10 w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-sm text-[var(--color-text-primary)]";
const ALIGNS: { value: Align; label: string }[] = [{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }];
const LINK = "text-sm font-medium text-[var(--color-qbo-link)] hover:underline";

/** QuickBooks' Customize drawer for a list report: Data (filters, columns, number format) and Visual (header, footer, cells, rows, gridlines). Nothing applies until "Apply changes". */
export function ListReportCustomize<T>({ settings, columns, defaults, onApply, onClose }: { settings: ListReportSettings; columns: ListColumn<T>[]; defaults: ListReportSettings; onApply: (next: ListReportSettings) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(settings);
  const [tab, setTab] = useState<"data" | "visual">("data");
  const [dragging, setDragging] = useState<number | null>(null);
  const changed = JSON.stringify(draft) !== JSON.stringify(settings);
  const patch = (next: Partial<ListReportSettings>) => setDraft((d) => ({ ...d, ...next }));
  const label = (key: string) => columns.find((c) => c.key === key)?.label ?? key;

  const setFilter = (index: number, next: ListFilter) => patch({ filters: draft.filters.map((f, i) => (i === index ? next : f)) });
  const filterable = columns.filter((c) => c.filter);
  const addFilter = () => filterable[0] && patch({ filters: [...draft.filters, { field: filterable[0].key, conditions: [newCondition(filterable[0].filter!.kind)] }] });
  const setCondition = (filter: ListFilter, index: number, ci: number, next: Partial<FilterCondition>) => setFilter(index, { ...filter, conditions: filter.conditions.map((c, i) => (i === ci ? { ...c, ...next } : c)) });
  function moveColumn(to: number) {
    if (dragging === null || dragging === to) return;
    const next = [...draft.columns];
    const [moved] = next.splice(dragging, 1);
    next.splice(to, 0, moved);
    patch({ columns: next });
    setDragging(null);
  }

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
              <Group title="Filters" action={<div className="flex items-center justify-between text-[var(--color-icon-secondary)]"><span>Select your data filtering method</span><button type="button" onClick={() => patch({ filters: [] })} className={LINK}>Clear all</button></div>}>
                {draft.filters.map((filter, index) => {
                  const column = columns.find((c) => c.key === filter.field);
                  const kind = column?.filter?.kind ?? "item";
                  return (
                    <div key={index} className="flex flex-col gap-3 border-b border-[var(--color-divider-tertiary)] pb-3">
                      <div className="flex flex-col gap-1.5">Filter by
                        <div className="flex items-center gap-3">
                          <div className="flex-1"><FilterDropdown label="Filter by" searchable value={filter.field} options={filterable.map((c) => ({ value: c.key, label: c.key === "name" ? "Product/Service" : c.label }))} onChange={(field) => setFilter(index, { field, conditions: [newCondition(columns.find((c) => c.key === field)?.filter?.kind ?? "item")] })} /></div>
                          <button type="button" aria-label="Remove filter" onClick={() => patch({ filters: draft.filters.filter((_, i) => i !== index) })} className="rounded p-1.5 text-[var(--color-text-global)] hover:bg-[var(--color-container-background-secondary)]"><Trash2 className="h-5 w-5" /></button>
                        </div>
                      </div>
                      {filter.conditions.map((condition, ci) => {
                        const needs = conditionNeedsValue(condition.op);
                        return (
                          <div key={ci} className="flex flex-col gap-3">
                            <div className="flex flex-col gap-1.5">Condition
                              <FilterDropdown label="Condition" value={condition.op} options={conditionOptions(kind)} onChange={(op) => setCondition(filter, index, ci, { op, value: "", value2: "" })} />
                            </div>
                            {needs === "none" ? null : (
                              <div className="flex flex-col gap-1.5">Value
                                {kind === "date" ? (
                                  needs === "range" ? (
                                    <div className="flex items-center gap-3">
                                      <input type="date" aria-label="From" value={condition.value} onChange={(e) => setCondition(filter, index, ci, { value: e.target.value })} className={FIELD} />
                                      <input type="date" aria-label="To" value={condition.value2 ?? ""} onChange={(e) => setCondition(filter, index, ci, { value2: e.target.value })} className={FIELD} />
                                    </div>
                                  ) : <input type="date" aria-label="Value" value={condition.value} onChange={(e) => setCondition(filter, index, ci, { value: e.target.value })} className={FIELD} />
                                ) : (
                                  <FilterDropdown label="Value" searchable={kind === "item"} value={condition.value} options={(column?.filter?.options ?? []).map((o) => ({ value: o, label: o }))} onChange={(value) => setCondition(filter, index, ci, { value })} />
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <button type="button" onClick={() => setFilter(index, { ...filter, conditions: [...filter.conditions, newCondition(kind)] })} className={`self-start ${LINK}`}>+ Add condition</button>
                    </div>
                  );
                })}
                <button type="button" onClick={addFilter} className={`self-start ${LINK}`}>+ Add another filter</button>
              </Group>

              <Group title="Columns" action={<span className="text-[var(--color-icon-secondary)]">Drag columns to reorder. Tick the ones to show.</span>}>
                <ul>
                  {draft.columns.map((column, index) => (
                    <li key={column.key} draggable onDragStart={() => setDragging(index)} onDragOver={(e) => e.preventDefault()} onDrop={() => moveColumn(index)} className="flex items-center gap-3 py-2">
                      <Checkbox label={label(column.key)} checked={column.on} onChange={(e) => patch({ columns: draft.columns.map((c, i) => (i === index ? { ...c, on: e.target.checked } : c)) })} />
                      <GripVertical className="ml-auto h-5 w-5 cursor-grab text-[var(--color-icon-secondary)]" aria-hidden="true" />
                    </li>
                  ))}
                </ul>
              </Group>

              <Group title="Number format" action={<div className="flex items-center justify-between text-[var(--color-icon-secondary)]"><span>Choose how to format your data</span><button type="button" onClick={() => patch({ divideBy1000: false, hideCurrency: false, negative: "minus", negativeRed: false, decimals: 2 })} className={LINK}>Clear all</button></div>}>
                <Checkbox label="Divide by 1000" checked={draft.divideBy1000} onChange={(e) => patch({ divideBy1000: e.target.checked })} />
                <Checkbox label="Don’t show currency symbol" checked={draft.hideCurrency} onChange={(e) => patch({ hideCurrency: e.target.checked })} />
                <div>
                  <p className="mb-1.5 text-[var(--color-icon-secondary)]">Negative numbers</p>
                  <div className="flex items-center gap-4">
                    <select aria-label="Negative numbers" value={draft.negative} onChange={(e) => patch({ negative: e.target.value as NegativeFormat })} className={`${FIELD} w-32`}>
                      <option value="minus">-100</option><option value="parens">(100)</option><option value="trailing">100-</option>
                    </select>
                    <Checkbox label="Show in red" checked={draft.negativeRed} onChange={(e) => patch({ negativeRed: e.target.checked })} />
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-[var(--color-icon-secondary)]">Decimals</p>
                  <div className="flex flex-col gap-2">
                    <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="list-decimals" checked={draft.decimals === 0} onChange={() => patch({ decimals: 0 })} className="h-4 w-4 accent-[var(--color-qbo-green)]" />Round to the nearest whole number</label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name="list-decimals" checked={draft.decimals > 0} onChange={() => patch({ decimals: 2 })} className="h-4 w-4 accent-[var(--color-qbo-green)]" />
                      Show decimals up to
                      <select aria-label="Decimal places" value={Math.max(1, draft.decimals)} onChange={(e) => patch({ decimals: Number(e.target.value) })} className="h-9 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2">
                        {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      places
                    </label>
                  </div>
                </div>
              </Group>
            </>
          ) : (
            <>
              <p className="py-3 text-[var(--color-icon-secondary)]">Change the format of this report</p>
              <Group title="Header">
                <Checkbox label="Company name" checked={draft.header.companyName} onChange={(e) => patch({ header: { ...draft.header, companyName: e.target.checked } })} />
                <Checkbox label="Report title" checked={draft.header.reportTitle} onChange={(e) => patch({ header: { ...draft.header, reportTitle: e.target.checked } })} />
                <Radios label="Header layout" value={draft.header.layout} options={[{ value: "company", label: "Company name first" }, { value: "title", label: "Report title first" }]} onChange={(layout) => patch({ header: { ...draft.header, layout } })} />
                <Radios label="Alignment" value={draft.header.align} options={ALIGNS} onChange={(align) => patch({ header: { ...draft.header, align } })} />
              </Group>
              <Group title="Footer" action={<span className="text-[var(--color-icon-secondary)]">Choose how to format your data</span>}>
                <Checkbox label="Date prepared" checked={draft.footer.date} onChange={(e) => patch({ footer: { ...draft.footer, date: e.target.checked } })} />
                <Checkbox label="Time prepared" checked={draft.footer.time} onChange={(e) => patch({ footer: { ...draft.footer, time: e.target.checked } })} />
                <Radios label="Alignment" value={draft.footer.align} options={ALIGNS} onChange={(align) => patch({ footer: { ...draft.footer, align } })} />
              </Group>
              <Group title="Cell settings">
                <Radios label="Show empty cells as" value={draft.emptyCells} options={[{ value: "dash", label: "Dash" }, { value: "blank", label: "Blank" }]} onChange={(emptyCells) => patch({ emptyCells })} />
              </Group>
              <Group title="Column settings">
                {draft.columns.filter((c) => c.on).map((c) => (
                  <Toggle key={c.key} label={label(c.key)} checked={true} onChange={() => patch({ columns: draft.columns.map((x) => (x.key === c.key ? { ...x, on: false } : x)) })} />
                ))}
              </Group>
              <Group title="Row settings">
                <Toggle label="Banded row color" checked={draft.banded} onChange={(banded) => patch({ banded })} />
              </Group>
              <Group title="Gridlines">
                <label className="flex items-center justify-between">
                  <span className="text-[var(--color-icon-secondary)]">Report borders</span>
                  <select value={draft.borders} onChange={(e) => patch({ borders: e.target.value as BorderStyle })} className={`${FIELD} w-56`}>
                    {BORDER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              </Group>
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] px-6 py-4">
          <button type="button" onClick={onClose} className="px-2 text-base text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">Cancel</button>
          <div className="flex items-center gap-4">
            {JSON.stringify(draft) !== JSON.stringify(defaults) ? <button type="button" onClick={() => setDraft(defaults)} className={LINK}>Reset to default</button> : null}
            <button type="button" disabled={!changed} onClick={() => onApply(draft)} className={`${QBO_SPLIT_MAIN_BUTTON} rounded-md disabled:cursor-not-allowed disabled:opacity-50`}>Apply changes</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
