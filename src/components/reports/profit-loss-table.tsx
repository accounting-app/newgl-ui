"use client";

import { Fragment } from "react";
import { ReportAccountRows, type ReportValueColumn } from "@/components/reports/report-account-rows";
import { ReportSection } from "@/components/reports/report-section";
import type { PLModel, PLSectionKey, PLTotalKey } from "@/lib/accounting/profit-loss";
import { formatReportAmount, sectionTitle, type ReportSettings, type TitleKey } from "@/lib/reports/report-settings";

// The Profit and Loss table in QuickBooks' order:
//   Income, Cost of Goods Sold, Gross Profit, Expenses, Net Operating Income, Other Income, Other Expenses, Net Other Income, Net Income.

type Props = {
  model: PLModel;
  columns: ReportValueColumn[];
  columnLabels: string[];
  settings: ReportSettings;
  openSections: Record<string, boolean>;
  collapsedAccounts: Set<string>;
  onToggleSection: (key: string) => void;
  onToggleAccount: (fullName: string) => void;
  onDrill: (section: PLSectionKey, title: string) => void;
};

const BAND = "bg-[var(--color-report-row-alt)]";

export function ProfitLossTable({ model, columns, columnLabels, settings, openSections, collapsedAccounts, onToggleSection, onToggleAccount, onDrill }: Props) {
  const title = (key: TitleKey) => sectionTitle(settings, key);
  const format = (value: number, kind: "money" | "percent") =>
    kind === "percent" ? formatPercent(value, false) : formatReportAmount(value, settings, false);

  // A change of exactly 0% on a row is an empty cell, like any other empty amount.
  function formatPercent(value: number, isTotal: boolean) {
    if (value === 0 && !isTotal) return { text: settings.visual.emptyCells === "dash" ? "-" : "", negative: false };
    return { text: `${value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, negative: false };
  }

  function Cells({ values, bold }: { values: number[]; bold?: boolean }) {
    return (
      <>
        {columns.map((column, index) => {
          const value = values[index] ?? 0;
          const shown = column.format === "percent" ? formatPercent(value, true) : formatReportAmount(value, settings, true);
          return (
            <td key={column.key} className={`px-3 py-1.5 text-right ${bold ? "font-semibold" : ""} ${shown.negative && settings.data.negativeRed ? "text-red-600" : ""}`}>{shown.text}</td>
          );
        })}
      </>
    );
  }

  const section = (key: PLSectionKey, titleKey: TitleKey, totalKey: PLTotalKey, always: boolean) => {
    if (!always && model.rows[key].length === 0) return null;
    return (
      <ReportSection label={title(titleKey)} isOpen={openSections[key] ?? true} onToggle={() => onToggleSection(key)} valueColumnCount={columns.length} headerClassName={BAND} collapsedSummary={<Cells values={model.totals[totalKey]} bold />}>
        <ReportAccountRows
          rows={model.rows[key]}
          columns={columns}
          collapsedNames={collapsedAccounts}
          rowKeyPrefix={key}
          formatValue={(value, kind) => {
            const shown = format(value, kind);
            return { text: shown.text, negative: shown.negative && settings.data.negativeRed };
          }}
          onToggleCollapse={onToggleAccount}
          onDrillAmount={() => onDrill(key, title(titleKey))}
        />
        <tr className="border-y border-[var(--color-text-primary)]/40">
          <td className="px-3 py-1.5 pl-6 font-semibold">Total {title(titleKey)}</td>
          <Cells values={model.totals[totalKey]} bold />
        </tr>
      </ReportSection>
    );
  };

  const computed = (titleKey: TitleKey, totalKey: PLTotalKey) => (
    <tr className={`border-y border-[var(--color-text-primary)]/40 ${BAND}`}>
      <td className="px-3 py-1.5 font-semibold">{title(titleKey)}</td>
      <Cells values={model.totals[totalKey]} bold />
    </tr>
  );

  const hasOther = model.rows.otherIncome.length > 0 || model.rows.otherExpenses.length > 0;

  return (
    <Fragment>
      <thead>
        <tr className="border-b-2 border-[var(--color-divider-tertiary)]">
          <th className="w-1/2 py-2" />
          {columnLabels.map((label, i) => (
            <th key={columns[i].key} className="border-l border-[var(--color-divider-tertiary)] px-3 py-2 text-right font-semibold">{label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {section("income", "income", "income", true)}
        {section("cogs", "cogs", "cogs", false)}
        {computed("grossProfit", "grossProfit")}
        {section("expenses", "expenses", "expenses", true)}
        {computed("netOperating", "netOperating")}
        {section("otherIncome", "otherIncome", "otherIncome", false)}
        {section("otherExpenses", "otherExpenses", "otherExpenses", false)}
        {hasOther ? computed("netOther", "netOther") : null}
        {computed("netIncome", "netIncome")}
      </tbody>
    </Fragment>
  );
}
