"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { addDaysIso } from "@/lib/accounting/bill-terms";
import { localTodayIso } from "@/shared/utils/date";

// Pieces shared by QBO's Receive Payment and Bill Payment screens.

export const SECTION_TITLE = "text-2xl font-bold text-[var(--color-text-global)]";
export const RT_BUTTON = "rounded-lg border border-[var(--color-negative)] px-3 py-2 text-xs font-bold text-[var(--color-negative)] hover:bg-[var(--color-action-passive-subtle-hover)] disabled:cursor-not-allowed disabled:opacity-60";
export const TH = "border-l border-[var(--color-divider-tertiary)] px-3 py-3";
export const TD = "border-l border-[var(--color-divider-tertiary)] px-3 py-3";
export const CHECKBOX = "h-5 w-5 cursor-pointer accent-[var(--color-ui-primary)] disabled:cursor-not-allowed";
export const PAYMENT_BOX = "ml-auto block h-9 w-full max-w-[160px] rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-right leading-9";

export type DocFilter = "all" | "overdue" | "next30";
export type DocSort = "due" | "original" | "open" | "label";
const DOC_FILTER_LABELS: Record<DocFilter, string> = { all: "All", overdue: "Overdue", next30: "Due in the next 30 days" };
const DOC_SORT_LABELS: Record<DocSort, string> = {
  due: "Due date (oldest first)",
  original: "Original amount (largest first)",
  open: "Open balance (largest first)",
  label: "Description (A to Z)"
};

/** Applies the list filter and sort chosen in ListTools to open invoices or bills. */
export function filterAndSortDocs<T>(
  rows: T[],
  filter: DocFilter,
  sort: DocSort,
  get: (row: T) => { dueDate: string; original: number; open: number; label: string }
): T[] {
  const today = localTodayIso();
  const limit = addDaysIso(today, 30);
  return rows
    .filter((row) => {
      const due = get(row).dueDate;
      if (filter === "overdue") return due < today;
      if (filter === "next30") return due >= today && due <= limit;
      return true;
    })
    .sort((x, y) => {
      const a = get(x);
      const b = get(y);
      if (sort === "original") return b.original - a.original;
      if (sort === "open") return b.open - a.open;
      if (sort === "label") return a.label.localeCompare(b.label);
      return a.dueDate.localeCompare(b.dueDate);
    });
}

/** QBO's search box and "Filter" row above each of the two lists. Pass `view` to turn on the filter and the list settings. */
export function ListTools({
  placeholder,
  value,
  onChange,
  view,
  children
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  view?: { filter: DocFilter; onFilter: (filter: DocFilter) => void; sort: DocSort; onSort: (sort: DocSort) => void };
  children?: React.ReactNode;
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filterOpen && !settingsOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) setFilterOpen(false);
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) setSettingsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [filterOpen, settingsOpen]);

  const radio = (name: string, label: string, checked: boolean, onSelect: () => void) => (
    <label key={label} className="flex cursor-pointer items-center gap-2 py-1 text-sm text-[var(--color-text-global)]">
      <input type="radio" name={name} checked={checked} onChange={onSelect} />
      {label}
    </label>
  );

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <div className="w-[200px]">
        <InputField value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder} />
      </div>
      {view ? (
        <div className="relative" ref={filterRef}>
          <Button variant="secondary" className="!rounded-md" aria-expanded={filterOpen} onClick={() => setFilterOpen((v) => !v)}>
            Filter <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          {filterOpen ? (
            <div className="absolute left-0 top-full z-20 mt-2 w-60 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
              <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">Due date</p>
              {(Object.keys(DOC_FILTER_LABELS) as DocFilter[]).map((key) =>
                radio(`doc-filter-${placeholder}`, DOC_FILTER_LABELS[key], view.filter === key, () => {
                  view.onFilter(key);
                  setFilterOpen(false);
                })
              )}
            </div>
          ) : null}
        </div>
      ) : (
        <Button variant="secondary" className="!rounded-md" disabled title="Filters aren't available yet">
          Filter <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      <span className="px-2 text-sm">{view ? DOC_FILTER_LABELS[view.filter] : "All"}</span>
      {children}
      {view ? (
        <div className="relative ml-auto" ref={settingsRef}>
          <button type="button" aria-label="List settings" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((v) => !v)} className="p-2 hover:bg-[var(--color-action-passive-subtle-hover)]">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
          {settingsOpen ? (
            <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 text-left shadow-lg">
              <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">Sort by</p>
              {(Object.keys(DOC_SORT_LABELS) as DocSort[]).map((key) =>
                radio(`doc-sort-${placeholder}`, DOC_SORT_LABELS[key], view.sort === key, () => {
                  view.onSort(key);
                  setSettingsOpen(false);
                })
              )}
            </div>
          ) : null}
        </div>
      ) : (
        <button type="button" disabled aria-label="List settings" title="List settings aren't available yet" className="ml-auto cursor-not-allowed p-2 opacity-60">
          <Settings className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function ListCount({ count }: { count: number }) {
  return (
    <div className="mt-3 flex items-center justify-end gap-3 text-sm">
      <span>{count === 0 ? "0 of 0" : `1 - ${count} of ${count} items`}</span>
      <ChevronLeft className="h-4 w-4 opacity-40" aria-hidden="true" />
      <span>Page</span>
      <span className="flex h-9 w-10 items-center justify-center rounded border border-[var(--color-input-border-primary)]">1</span>
      <span>of 1</span>
      <ChevronRight className="h-4 w-4 opacity-40" aria-hidden="true" />
    </div>
  );
}

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const typed = (value: string) => value.replace(/[^0-9.]/g, "");
const HEAD_ROW = "border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase text-[var(--color-text-global)]";
const TABLE = "mt-4 w-full table-fixed border-collapse border-b-2 border-[var(--color-divider-tertiary)] text-sm";

export type DocumentRow = {
  id: string;
  label: string;
  dueDate: string;
  original: number;
  open: number;
  /** What the payment being edited has already put on this document. */
  appliedHere: number;
};

/** The open invoices or bills, each with a tick and an editable payment. */
export function OpenDocumentsTable({
  rows,
  payments,
  noun,
  dueHeading,
  emptyText,
  onToggle,
  onToggleAll,
  onPayment
}: {
  rows: DocumentRow[];
  payments: Record<string, string>;
  noun: "invoice" | "bill";
  dueHeading: string;
  emptyText: string;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[]) => void;
  onPayment: (id: string, value: string) => void;
}) {
  const payable = rows.filter((row) => row.open > 0);
  return (
    <table className={TABLE}>
      <thead>
        <tr className={HEAD_ROW}>
          <th className="w-14 px-3 py-3 text-center">
            <input type="checkbox" aria-label={`Select all ${noun}s`} checked={payable.length > 0 && payable.every((row) => row.id in payments)} disabled={payable.length === 0} onChange={() => onToggleAll(payable.map((row) => row.id))} className={CHECKBOX} />
          </th>
          <th className={TH}>Description</th>
          <th className={`${TH} w-[16%]`}>{dueHeading}</th>
          <th className={`${TH} w-[19%] text-right`}>Original amount</th>
          <th className={`${TH} w-[19%] text-right`}>Open balance</th>
          <th className={`${TH} w-[16%] text-right`}>Payment</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const canPay = row.open > 0;
          return (
            <tr key={row.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="px-3 py-3 text-center">
                <input type="checkbox" aria-label={`Pay ${row.label}`} checked={canPay ? row.id in payments : true} disabled={!canPay} onChange={() => onToggle(row.id)} className={CHECKBOX} />
              </td>
              <td className={TD}>
                {row.label}
                {row.appliedHere > 0 ? <span className="block text-xs">{money(row.appliedHere)} applied by this payment</span> : null}
              </td>
              <td className={TD}>{usDate(row.dueDate)}</td>
              <td className={`${TD} text-right`}>{money(row.original)}</td>
              <td className={`${TD} text-right`}>{money(row.open)}</td>
              <td className={TD}>
                {canPay ? (
                  <input inputMode="decimal" aria-label={`Payment for ${row.label}`} value={payments[row.id] ?? ""} onChange={(event) => onPayment(row.id, typed(event.target.value))} className={PAYMENT_BOX} />
                ) : (
                  <span className={PAYMENT_BOX}>{row.appliedHere.toFixed(2)}</span>
                )}
              </td>
            </tr>
          );
        })}
        {rows.length === 0 ? (
          <tr>
            <td colSpan={6} className="px-3 py-14 text-center">{emptyText}</td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}

/** Unapplied payments that can be put toward the invoices or bills above. */
export function CreditsTable({
  rows,
  used,
  href,
  onToggle,
  onAmount
}: {
  rows: { id: string; date: string; original: number; amount: number }[];
  used: Record<string, string>;
  href: (id: string) => string;
  onToggle: (id: string) => void;
  onAmount: (id: string, value: string) => void;
}) {
  return (
    <table className={TABLE}>
      <thead>
        <tr className={HEAD_ROW}>
          <th className="w-14 px-3 py-3" />
          <th className={TH}>Description</th>
          <th className={`${TH} w-[22%] text-right`}>Original amount</th>
          <th className={`${TH} w-[24%] text-right`}>Open balance</th>
          <th className={`${TH} w-[16%] text-right`}>Payment</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-[var(--color-divider-tertiary)]">
            <td className="px-3 py-3 text-center">
              <input type="checkbox" aria-label={`Use credit from ${usDate(row.date)}`} checked={row.id in used} onChange={() => onToggle(row.id)} className={CHECKBOX} />
            </td>
            <td className={TD}>
              <a href={href(row.id)} className="text-[var(--color-link-action)] hover:underline">Unapplied payment</a> <span className="text-xs">({usDate(row.date)})</span>
            </td>
            <td className={`${TD} text-right`}>{money(row.original)}</td>
            <td className={`${TD} text-right`}>{money(row.amount)}</td>
            <td className={TD}>
              <input inputMode="decimal" aria-label={`Credit used from ${usDate(row.date)}`} value={used[row.id] ?? ""} onChange={(event) => onAmount(row.id, typed(event.target.value))} className={PAYMENT_BOX} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
