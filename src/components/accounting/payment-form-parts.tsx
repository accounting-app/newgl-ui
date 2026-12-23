"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { addDaysIso } from "@/lib/accounting/bill-terms";
import { localTodayIso } from "@/shared/utils/date";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";

// Pieces shared by QBO's Receive Payment and Bill Payment screens.

export const SECTION_TITLE = "text-2xl font-bold text-[var(--color-text-global)]";
// RIGHTTOOL (no number) RightTool-style extra buttons on forms
export const RT_BUTTON = "rounded-lg border border-[var(--color-divider-secondary,var(--color-divider-tertiary))] px-3 py-2 text-xs font-bold text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)] disabled:cursor-not-allowed disabled:opacity-60";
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

// The Credits list has no due date, so it filters and sorts by the credit's date and amount.
export type CreditFilter = "all" | "last30" | "older";
export type CreditSort = "newest" | "oldest" | "largest";
export const CREDIT_VIEW = {
  heading: "Date",
  filterLabels: { all: "All", last30: "Last 30 days", older: "Older than 30 days" } as Record<CreditFilter, string>,
  sortLabels: { newest: "Date (newest first)", oldest: "Date (oldest first)", largest: "Amount (largest first)" } as Record<CreditSort, string>
};

/** Applies the Credits list filter and sort. */
export function filterAndSortCredits<T extends { date: string; amount: number }>(rows: T[], filter: CreditFilter, sort: CreditSort): T[] {
  const limit = addDaysIso(localTodayIso(), -30);
  return rows
    .filter((row) => (filter === "last30" ? row.date >= limit : filter === "older" ? row.date < limit : true))
    .sort((a, b) => (sort === "largest" ? b.amount - a.amount : sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
}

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

/** What a list's Filter and List settings menus offer; the labels default to the invoice / bill ones. */
export type ListView = {
  filter: string;
  onFilter: (filter: never) => void;
  sort: string;
  onSort: (sort: never) => void;
  heading?: string;
  filterLabels?: Record<string, string>;
  sortLabels?: Record<string, string>;
};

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
  view?: ListView;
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

  const filterLabels: Record<string, string> = view?.filterLabels ?? DOC_FILTER_LABELS;
  const sortLabels: Record<string, string> = view?.sortLabels ?? DOC_SORT_LABELS;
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
              <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">{view.heading ?? "Due date"}</p>
              {Object.keys(filterLabels).map((key) =>
                radio(`doc-filter-${placeholder}`, filterLabels[key], view.filter === key, () => {
                  view.onFilter(key as never);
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
      <span className="px-2 text-sm">{view ? filterLabels[view.filter] : "All"}</span>
      {children}
      {view ? (
        <div className="relative ml-auto" ref={settingsRef}>
          <button type="button" aria-label="List settings" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((v) => !v)} className="p-2 hover:bg-[var(--color-action-passive-subtle-hover)]">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
          {settingsOpen ? (
            <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 text-left shadow-lg">
              <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">Sort by</p>
              {Object.keys(sortLabels).map((key) =>
                radio(`doc-sort-${placeholder}`, sortLabels[key], view.sort === key, () => {
                  view.onSort(key as never);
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

export type ExtraColumn = "date" | "pastDue";
export const EXTRA_COLUMN_LABELS: Record<ExtraColumn, string> = { date: "Transaction date", pastDue: "Days past due" };

/** "More Fields": which extra columns the open-documents table shows, remembered per company and form. */
export function useExtraColumns(formKey: string) {
  const { activeCompany } = useCompany();
  const key = activeCompany ? companyScopedKey(activeCompany.name, `${formKey}-extra-columns`) : `newgl:phase1:pending:${formKey}-extra-columns`;
  return usePersistedJSON<ExtraColumn[]>(key, []);
}

// RIGHTTOOL #221 Receive Payment Screen Enhancements
/** The RightTool "More Fields" button with its tick list. */
export function MoreFieldsButton({ value, onChange }: { value: ExtraColumn[]; onChange: (next: ExtraColumn[]) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={RT_BUTTON}>More Fields</button>
      {open ? (
        <div className="absolute left-0 top-full z-20 mt-2 w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
          <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">Show columns</p>
          {(Object.keys(EXTRA_COLUMN_LABELS) as ExtraColumn[]).map((key) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 py-1 text-sm text-[var(--color-text-global)]">
              <input type="checkbox" checked={value.includes(key)} onChange={() => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key])} />
              {EXTRA_COLUMN_LABELS[key]}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Whole days between today and a due date; positive when the date has passed. */
export function daysPastDue(dueDate: string, today = localTodayIso()): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86400000);
}

export type DocumentRow = {
  id: string;
  /** The invoice or bill date, for the "Transaction date" extra column. */
  date?: string;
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
  onPayment,
  extraColumns = []
}: {
  rows: DocumentRow[];
  payments: Record<string, string>;
  noun: "invoice" | "bill";
  dueHeading: string;
  emptyText: string;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[]) => void;
  onPayment: (id: string, value: string) => void;
  extraColumns?: ExtraColumn[];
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
          {extraColumns.map((key) => <th key={key} className={`${TH} w-[12%]`}>{EXTRA_COLUMN_LABELS[key]}</th>)}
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
              {extraColumns.map((key) => (
                <td key={key} className={TD}>{key === "date" ? (row.date ? usDate(row.date) : "") : Math.max(0, daysPastDue(row.dueDate))}</td>
              ))}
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
            <td colSpan={6 + extraColumns.length} className="px-3 py-14 text-center">{emptyText}</td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}

/** Unapplied payments and credits that can be put toward the invoices or bills above. */
const CREDIT_KINDS: Record<string, { label: string; path: string }> = { CREDIT_MEMO: { label: "Credit memo", path: "/creditmemo" }, VENDOR_CREDIT: { label: "Vendor credit", path: "/vendorcredit" } };

export function CreditsTable({
  rows,
  used,
  href,
  onToggle,
  onAmount
}: {
  rows: { id: string; date: string; original: number; amount: number; type?: string }[];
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
              <a href={CREDIT_KINDS[row.type ?? ""] ? `${CREDIT_KINDS[row.type ?? ""]!.path}?txnId=${row.id}` : href(row.id)} className="text-[var(--color-link-action)] hover:underline">{CREDIT_KINDS[row.type ?? ""]?.label ?? "Unapplied payment"}</a> <span className="text-xs">({usDate(row.date)})</span>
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
