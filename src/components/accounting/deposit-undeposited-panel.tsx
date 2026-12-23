"use client";

import { useMemo, useRef, useState } from "react";
import { keepShiftClick } from "@/lib/range-select";
import { DateField } from "@/components/ui/date-field";
import { downloadCsv } from "@/lib/export/list-export";
import { filterUndeposited, undepositedList, type UndepositedItem } from "@/lib/accounting/undeposited";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const show = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

type Props = {
  items: UndepositedItem[];
  methods: string[];
  selectedIds: Set<string>;
  onToggle: (item: UndepositedItem) => void;
  onToggleAll: (items: UndepositedItem[], on: boolean) => void;
};

// RIGHTTOOL #9 Show/Hide Undeposited Funds
/** The payments waiting in Undeposited Funds: tick the ones in this deposit. Hide or show it, filter by start date and method, export the list. */
export function UndepositedPanel({ items, methods, selectedIds, onToggle, onToggleAll }: Props) {
  const [visible, setVisible] = useState(true);
  const lastTicked = useRef<string | null>(null);
  // RIGHTTOOL #87 Filter Payments By Start Date
  const [from, setFrom] = useState("");
  const [method, setMethod] = useState("");
  const shown = useMemo(() => filterUndeposited(items, { from, method }), [items, from, method]);
  const picked = items.filter((i) => selectedIds.has(i.id));
  // RIGHTTOOL #166 Bank Deposit Selected Totals on Sticky Header
  const pickedTotal = picked.reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;
  const allOn = shown.length > 0 && shown.every((i) => selectedIds.has(i.id));

  return (
    <section className="mb-8">
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <h2 className="text-2xl font-semibold text-[var(--color-text-global)]">Payments waiting to be deposited ({items.length})</h2>
        <button type="button" onClick={() => setVisible((v) => !v)} aria-expanded={visible} className="text-sm font-medium text-[var(--color-link-action)] hover:underline">
          {visible ? "Hide" : "Show"}
        </button>
        {visible && items.length > 0 ? (
          <button type="button" onClick={() => downloadCsv(undepositedList(shown), "undeposited-payments")} className="text-sm font-medium text-[var(--color-link-action)] hover:underline">
            {/* RIGHTTOOL #167 Export Undeposited Payments */}
            Export to CSV
          </button>
        ) : null}
      </div>
      {visible ? (
        items.length === 0 ? (
          <p className="text-sm text-[var(--color-text-primary)]">Nothing is waiting in Undeposited Funds.</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-end gap-4">
              <div className="w-48">
                <label className="mb-1 block text-xs font-semibold uppercase text-[var(--color-text-global)]" htmlFor="undep-from">From date</label>
                <DateField id="undep-from" value={from} onChange={setFrom} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[var(--color-text-global)]" htmlFor="undep-method">Payment method</label>
                <select id="undep-method" value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-sm">
                  <option value="">All</option>
                  {methods.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <div className="max-h-72 overflow-auto">
              <table className="w-full table-fixed border-collapse text-sm">
                <thead className="sticky top-0 bg-[var(--color-container-background-primary)]">
                  <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase text-[var(--color-text-global)]">
                    <th className="w-10 px-2 py-2"><input type="checkbox" aria-label="Select all shown" checked={allOn} onChange={() => onToggleAll(shown, !allOn)} /></th>
                    <th className="w-28 px-2 py-2">Date</th>
                    <th className="px-2 py-2">Received from</th>
                    <th className="w-28 px-2 py-2">Ref no.</th>
                    <th className="w-36 px-2 py-2">Method</th>
                    <th className="w-32 px-2 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((i) => (
                    <tr key={i.id} className="cursor-pointer border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]" onClick={() => onToggle(i)}>
                      <td className="px-2 py-2"><input type="checkbox" aria-label={`Include ${i.payee || "payment"} ${show(i.date)}`} checked={selectedIds.has(i.id)} onMouseDown={keepShiftClick} onChange={(e) => {
                        // RIGHTTOOL #81 Shift-Click In All Lists
                        // RightTool shift-click: hold Shift to tick every payment from the last ticked one to this one.
                        const ids = shown.map((x) => x.id);
                        const a = (e.nativeEvent as MouseEvent).shiftKey && lastTicked.current ? ids.indexOf(lastTicked.current) : -1;
                        const b = ids.indexOf(i.id);
                        if (a >= 0 && b >= 0) onToggleAll(shown.slice(Math.min(a, b), Math.max(a, b) + 1), e.target.checked);
                        else onToggle(i);
                        lastTicked.current = i.id;
                      }} onClick={(e) => e.stopPropagation()} /></td>
                      <td className="px-2 py-2">{show(i.date)}</td>
                      <td className="truncate px-2 py-2">{i.payee}</td>
                      <td className="truncate px-2 py-2">{i.ref}</td>
                      <td className="truncate px-2 py-2">{i.method}</td>
                      <td className="px-2 py-2 text-right">{money(i.amount)}</td>
                    </tr>
                  ))}
                  {shown.length === 0 ? <tr><td colSpan={6} className="px-2 py-4 text-[var(--color-text-primary)]">No payments match those filters.</td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="sticky bottom-0 mt-2 flex justify-end gap-6 border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-2 text-sm font-semibold text-[var(--color-text-global)]">
              <span>{picked.length} selected</span>
              <span>{money(pickedTotal)}</span>
            </div>
          </>
        )
      ) : null}
    </section>
  );
}
