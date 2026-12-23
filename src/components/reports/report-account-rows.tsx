"use client";

import { createContext, useContext } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { filterCollapsed, sortRowsByTotalDesc } from "@/lib/accounting/account-hierarchy";
import type { HierarchyRow, HierarchyRowWithValues } from "@/lib/accounting/account-hierarchy";

export type ReportValueColumn = { key: string; format: "money" | "percent" };

export type FormatValue = (value: number, format: "money" | "percent") => { text: string; negative: boolean };
/** A report that wraps its tables in this provider has every account row written the same way (Customize settings). */
export const ReportFormatContext = createContext<FormatValue | null>(null);

/** A short note shown after an account's name (the Balance Sheet's "reconciled through" dates), keyed by the row's full name. */
// RIGHTTOOL #247 Right Click Menu in Modern Reports
/** RightTool right-click on a report number: the page shows a small menu for that row. */
export const ReportRowMenuContext = createContext<((row: HierarchyRow, x: number, y: number) => void) | null>(null);
// RIGHTTOOL #51 Preset Sort Total Descending (Summary Reports with Total)
/** RightTool "Sort Total Descending": biggest account first within each group. */
export const ReportSortContext = createContext(false);
export const ReportRowNotesContext = createContext<ReadonlyMap<string, string>>(new Map());

type ReportAccountRowsProps = {
  rows: HierarchyRow[] | HierarchyRowWithValues[];
  collapsedNames: Set<string>;
  rowKeyPrefix: string;
  /** Left padding for depth-0 rows in rem (default 1.5 = px-6). */
  baseIndentRem?: number;
  /** Additional left padding per depth level in rem (default 1.5). */
  indentStepRem?: number;
  onToggleCollapse: (fullName: string) => void;
  onDrillAmount: (row: HierarchyRow) => void;
  /**
   * When provided, renders one <td> per column reading from row.values[i]
   * (compare / columnar reports) instead of the single row.amount column.
   * Only the first column stays clickable for drill-down.
   */
  columns?: ReportValueColumn[];
  /**
   * How an amount is written. Without it the amount is shown as an absolute dollar value (Trial Balance);
   * Profit and Loss passes the Customize settings, which keep the sign and the number format.
   */
  formatValue?: FormatValue;
};

function formatMoney(value: number): string {
  return Math.abs(value).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercent(value: number): string {
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function formatCell(value: number, format: "money" | "percent"): string {
  return format === "percent" ? formatPercent(value) : formatMoney(value);
}

/**
 * Renders a DFS-ordered list of HierarchyRows as <tr> elements inside a
 * <tbody>. Returns a React Fragment so it can be placed directly inside any
 * <tbody> without breaking table semantics.
 *
 * - Rows with children show a ▼/▶ chevron; clicking the name cell
 *   toggles their subtree (calls onToggleCollapse).
 * - Clicking the amount cell triggers drill-down (calls onDrillAmount).
 */
export function ReportAccountRows({
  rows,
  collapsedNames,
  rowKeyPrefix,
  baseIndentRem = 1.5,
  indentStepRem = 1.5,
  onToggleCollapse,
  onDrillAmount,
  columns,
  formatValue: formatProp,
}: ReportAccountRowsProps) {
  const notes = useContext(ReportRowNotesContext);
  const openMenu = useContext(ReportRowMenuContext);
  const menuProps = (row: HierarchyRow) => (openMenu ? { onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); openMenu(row, e.clientX, e.clientY); } } : {});
  const fromContext = useContext(ReportFormatContext);
  const formatValue = formatProp ?? fromContext ?? undefined;
  const sortDesc = useContext(ReportSortContext);
  const visible = filterCollapsed(sortDesc ? sortRowsByTotalDesc(rows as HierarchyRowWithValues[]) : rows, collapsedNames);
  const show = (value: number, format: "money" | "percent") => formatValue?.(value, format) ?? { text: formatCell(value, format), negative: false };
  const red = (negative: boolean) => (negative ? "text-red-600" : "");

  return (
    <>
      {visible.map((row) => {
        const isCollapsed = row.hasChildren && collapsedNames.has(row.fullName);
        const paddingLeft = `${baseIndentRem + row.depth * indentStepRem}rem`;
        const values = (row as HierarchyRowWithValues).values;

        return (
          <tr
            key={`${rowKeyPrefix}-${row.fullName}`}
            className="report-row border-b border-[var(--color-container-background-secondary)]"
          >
            <td className="py-1 pr-3 text-[var(--color-text-primary)]" style={{ paddingLeft }} data-depth={row.depth}>
              {row.hasChildren ? (
                <button
                  type="button"
                  onClick={() => onToggleCollapse(row.fullName)}
                  aria-expanded={!isCollapsed}
                  className="flex w-full items-center gap-1 text-left"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3 w-3 shrink-0 text-[var(--color-icon-secondary)]" />
                  ) : (
                    <ChevronDown className="h-3 w-3 shrink-0 text-[var(--color-icon-secondary)]" />
                  )}
                  {row.label}
                  {notes.get(row.fullName) ? <span className="ml-2 text-xs text-[var(--color-icon-secondary)]">{notes.get(row.fullName)}</span> : null}
                </button>
              ) : (
                <span className="flex items-center gap-1">{row.label}{notes.get(row.fullName) ? <span className="ml-2 text-xs text-[var(--color-icon-secondary)]">{notes.get(row.fullName)}</span> : null}</span>
              )}
            </td>
            {columns ? (
              columns.map((column, index) =>
                index === 0 ? (
                  <td key={column.key} className="px-3 py-1 text-right">
                    <button
                      type="button"
                      onClick={() => onDrillAmount(row)}
                      {...menuProps(row)}
                      aria-label={`View transactions for ${row.label}`}
                      className="text-[var(--color-link-text)] hover:underline"
                    >
                      <span className={red(show(values?.[index] ?? 0, column.format).negative)}>{show(values?.[index] ?? 0, column.format).text}</span>
                    </button>
                  </td>
                ) : (
                  <td key={column.key} className={`px-3 py-1 text-right text-[var(--color-text-primary)] ${red(show(values?.[index] ?? 0, column.format).negative)}`}>
                    {show(values?.[index] ?? 0, column.format).text}
                  </td>
                )
              )
            ) : (
              <td className="px-3 py-1 text-right">
                <button
                  type="button"
                  onClick={() => onDrillAmount(row)}
                  {...menuProps(row)}
                  aria-label={`View transactions for ${row.label}`}
                  className="text-[var(--color-link-text)] hover:underline"
                >
                  <span className={red(show(row.amount, "money").negative)}>{show(row.amount, "money").text}</span>
                </button>
              </td>
            )}
          </tr>
        );
      })}
    </>
  );
}
