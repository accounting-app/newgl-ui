"use client";

import { useCompanyData } from "@/lib/local-store/use-company-data";
import { Suspense, createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SelectField } from "@/components/bank-register/select-field";
import {
  REPORT_COMPARE_TO_OPTIONS,
  REPORT_DEFAULT_COMPARE_TO,
  REPORT_DEFAULT_DISPLAY_COLUMNS_BY,
  REPORT_DEFAULT_PERIOD,
  REPORT_DISPLAY_COLUMNS_OPTIONS,
  REPORT_PERIOD_OPTIONS
} from "@/constants/ui";
import { REPORT_NAV_ITEMS } from "@/constants/reports";
import type { ReportType } from "@/constants/reports";
import { buildHierarchyRowsMulti, neededParentNames, type HierarchyRow } from "@/lib/accounting/account-hierarchy";
import type { ReportValueColumn } from "@/components/reports/report-account-rows";
import { ReportSection } from "@/components/reports/report-section";
import { ReportAccountRows, ReportFormatContext, ReportRowMenuContext, ReportRowNotesContext, ReportSortContext, type FormatValue } from "@/components/reports/report-account-rows";
import { ProfitLossTable } from "@/components/reports/profit-loss-table";
import { ReportHeaderBar } from "@/components/reports/report-header-bar";
import { removeReport, reportsOfType, saveReport, type SavedReport } from "@/lib/reports/saved-reports";
import { ReportCardToolbar, type Density } from "@/components/reports/report-card-toolbar";
import { ReportCustomizePanel } from "@/components/reports/report-customize-panel";
import { useManagementReports } from "@/lib/reports/use-management-reports";
import { useToast } from "@/components/ui/toast/toast-context";
import { stepRangeWithMemory, type StepMemory } from "@/lib/accounting/report-period";
import { getReconciliationSetup } from "@/lib/services/reconciliation-service";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, localId } from "@/lib/local-store/use-local-collection";
import { useCustomers } from "@/lib/hooks/use-customers";
import { useVendors } from "@/lib/hooks/use-vendors";
import {
  PL_SECTION_KEYS,
  buildPlModel,
  computeProfitAndLoss,
  filterByDate,
  signedImpact
} from "@/lib/accounting/profit-loss";
import { filterPostingsByPayee, payeeByTransaction } from "@/lib/reports/payee-filter";
import { postingsByClassOrLocation, usedClassesAndLocations } from "@/lib/reports/class-filter";
import { DEFAULT_REPORT_SETTINGS, formatReportAmount, preparedText, type ReportSettings } from "@/lib/reports/report-settings";
import { rowsToCsv, rowsToTsv, tableToRows } from "@/lib/reports/table-export";
import { getTransactionsForAccount } from "@/lib/accounting/drill-down";
import type { DrillTransaction } from "@/lib/accounting/drill-down";
import { isCreditNormalCategory } from "@/modules/accounting/presentation/transaction-type-policy";
import { loadOptions } from "@/lib/display-options";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { DEBIT_NORMAL_CATEGORIES } from "@/modules/accounting/domain/accounting-reports";
import type { Account, LedgerPosting, Transaction } from "@/modules/accounting/domain/models";
import { listInvoices } from "@/lib/services/invoices-service";
import type { Invoice } from "@/lib/services/invoices-service";
import { listBills } from "@/lib/services/bills-service";
import type { Bill } from "@/lib/services/bills-service";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { reportRowsHtml } from "@/lib/print/rows-html";

type ReportsPageProps = {
  reportType: ReportType;
};
type AccountingMethod = "cash" | "accrual";

/** What "Save As" keeps of a report: everything that can be changed on screen. */
type SavedReportState = {
  reportPeriod: ReportPeriodPreset;
  fromDate: string;
  toDate: string;
  accountingMethod: AccountingMethod;
  displayColumnsBy: string;
  compareTo: string;
  settings: ReportSettings;
  density: Density;
};
type ReportPeriodPreset =
  | "all_dates"
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "this_quarter"
  | "this_year"
  | "last_week"
  | "last_month"
  | "last_quarter"
  | "last_year"
  | "this_year_to_date"
  | "custom";

type DrillSection = {
  label: string;
  reportLabel: string;
  rows: Array<{ name: string; amount: number }>;
  total: number;
};

function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateRangeForPreset(preset: ReportPeriodPreset, today = new Date()): { from: string; to: string } {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const day = date.getDay();
  const weekStartsMonday = day === 0 ? -6 : 1 - day;

  switch (preset) {
    case "all_dates":
      return { from: "", to: "" };
    case "today":
      return { from: isoDate(date), to: isoDate(date) };
    case "yesterday": {
      const yesterday = new Date(date);
      yesterday.setDate(yesterday.getDate() - 1);
      return { from: isoDate(yesterday), to: isoDate(yesterday) };
    }
    case "this_week": {
      const start = new Date(date);
      start.setDate(start.getDate() + weekStartsMonday);
      return { from: isoDate(start), to: isoDate(date) };
    }
    case "this_month": {
      const start = new Date(date.getFullYear(), date.getMonth(), 1);
      const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
      return { from: isoDate(start), to: isoDate(end) };
    }
    case "this_quarter": {
      const quarterStartMonth = Math.floor(date.getMonth() / 3) * 3;
      const start = new Date(date.getFullYear(), quarterStartMonth, 1);
      const end = new Date(date.getFullYear(), quarterStartMonth + 3, 0);
      return { from: isoDate(start), to: isoDate(end) };
    }
    case "this_year": {
      const start = new Date(date.getFullYear(), 0, 1);
      const end = new Date(date.getFullYear(), 11, 31);
      return { from: isoDate(start), to: isoDate(end) };
    }
    case "last_week": {
      const thisWeekStart = new Date(date);
      thisWeekStart.setDate(thisWeekStart.getDate() + weekStartsMonday);
      const lastWeekStart = new Date(thisWeekStart);
      lastWeekStart.setDate(lastWeekStart.getDate() - 7);
      const lastWeekEnd = new Date(thisWeekStart);
      lastWeekEnd.setDate(lastWeekEnd.getDate() - 1);
      return { from: isoDate(lastWeekStart), to: isoDate(lastWeekEnd) };
    }
    case "last_month": {
      const start = new Date(date.getFullYear(), date.getMonth() - 1, 1);
      const end = new Date(date.getFullYear(), date.getMonth(), 0);
      return { from: isoDate(start), to: isoDate(end) };
    }
    case "last_quarter": {
      const quarterStartMonth = Math.floor(date.getMonth() / 3) * 3;
      const start = new Date(date.getFullYear(), quarterStartMonth - 3, 1);
      const end = new Date(date.getFullYear(), quarterStartMonth, 0);
      return { from: isoDate(start), to: isoDate(end) };
    }
    case "last_year": {
      const start = new Date(date.getFullYear() - 1, 0, 1);
      const end = new Date(date.getFullYear() - 1, 11, 31);
      return { from: isoDate(start), to: isoDate(end) };
    }
    case "this_year_to_date": {
      const start = new Date(date.getFullYear(), 0, 1);
      return { from: isoDate(start), to: isoDate(date) };
    }
    case "custom":
    default:
      return { from: "", to: "" };
  }
}

const VALID_REPORT_PERIODS = new Set(REPORT_PERIOD_OPTIONS.map((o) => o.value));
const VALID_DISPLAY_COLUMNS = new Set(REPORT_DISPLAY_COLUMNS_OPTIONS.map((o) => o.value));
const VALID_COMPARE_TO = new Set(REPORT_COMPARE_TO_OPTIONS.map((o) => o.value));

type ReportUrlFilters = {
  reportPeriod: ReportPeriodPreset;
  fromDate: string;
  toDate: string;
  accountingMethod: AccountingMethod;
  displayColumnsBy: string;
  compareTo: string;
};

function parseReportPeriod(searchParams: URLSearchParams): ReportPeriodPreset {
  const value = searchParams.get("reportPeriod");
  return (value && VALID_REPORT_PERIODS.has(value) ? value : REPORT_DEFAULT_PERIOD) as ReportPeriodPreset;
}

function parseAccountingMethod(searchParams: URLSearchParams): AccountingMethod {
  const value = searchParams.get("accountingMethod");
  return value === "cash" || value === "accrual" ? value : "cash";
}

function parseDisplayColumnsBy(searchParams: URLSearchParams): string {
  const value = searchParams.get("displayColumnsBy");
  return value && VALID_DISPLAY_COLUMNS.has(value) ? value : REPORT_DEFAULT_DISPLAY_COLUMNS_BY;
}

function parseCompareTo(searchParams: URLSearchParams): string {
  const value = searchParams.get("compareTo");
  return value && VALID_COMPARE_TO.has(value) ? value : REPORT_DEFAULT_COMPARE_TO;
}

function buildReportQueryString(filters: ReportUrlFilters): string {
  const params = new URLSearchParams();
  if (filters.reportPeriod !== REPORT_DEFAULT_PERIOD) params.set("reportPeriod", filters.reportPeriod);
  if (filters.reportPeriod === "custom") {
    if (filters.fromDate) params.set("from", filters.fromDate);
    if (filters.toDate) params.set("to", filters.toDate);
  }
  if (filters.accountingMethod !== "cash") params.set("accountingMethod", filters.accountingMethod);
  if (filters.displayColumnsBy !== REPORT_DEFAULT_DISPLAY_COLUMNS_BY)
    params.set("displayColumnsBy", filters.displayColumnsBy);
  if (filters.compareTo !== REPORT_DEFAULT_COMPARE_TO) params.set("compareTo", filters.compareTo);
  return params.toString();
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatPercent(value: number): string {
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Renders one <td> per column for a totals/summary row (both single- and multi-column reports use this). */
const ReportSettingsContext = createContext<ReportSettings>(DEFAULT_REPORT_SETTINGS);

function ReportValueCells({ values, columns }: { values: number[]; columns: ReportValueColumn[] }) {
  const settings = useContext(ReportSettingsContext);
  return (
    <>
      {columns.map((column, index) => {
        const value = values[index] ?? 0;
        const shown = column.format === "percent" ? { text: formatPercent(value), negative: false } : formatReportAmount(value, settings, true);
        return (
          <td key={column.key} className={`px-3 py-1 text-right font-semibold text-[var(--color-text-primary)] ${shown.negative && settings.data.negativeRed ? "text-red-600" : ""}`}>
            {shown.text}
          </td>
        );
      })}
    </>
  );
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${m}/${d}/${y}`;
}

function formatAsRange(from: string, to: string): string {
  if (!from && !to) return "All dates";
  if (from && to) {
    const fromDate = new Date(`${from}T00:00:00`);
    const toDate = new Date(`${to}T00:00:00`);
    return `${fromDate.toLocaleDateString("en-US", { month: "long", day: "numeric" })}-${toDate.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric"
    })}`;
  }
  const single = from || to;
  return /^\d{4}-\d{2}-\d{2}$/.test(single)
    ? new Date(`${single}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : single;
}

/**
 * Cash vs Accrual only matters for Income/Expense recognition timing, and
 * only for the two domains that can be "entered" before cash actually
 * moves: Invoices (AR) and Bills (AP). Everything else -- a direct deposit,
 * a card swipe recorded straight to an expense account -- has no AR/AP
 * leg, so cash and accrual agree on it already.
 *
 * An invoice/bill's *entry* transaction (postedTransactionId) posts
 * Dr AR/Cr Income or Dr Expense/Cr AP -- the honest accrual moment. Its
 * *payment* transaction (paymentTransactionId) only swaps AR/AP for Cash;
 * it never touches Income/Expense at all in this ledger, so there is
 * nothing in the raw postings for a cash-basis report to "pick up" once
 * the invoice/bill is paid. This synthesizes that missing recognition:
 * for cash basis, drop the entry transaction's Income/Expense posting
 * entirely (unless/until paid), and if/when it *is* paid, recognize the
 * full amount as of the payment date instead of the entry date.
 *
 * Each payment (or applied credit) recognizes its own share, so a part-paid
 * document shows only what has actually been paid.
 */
function buildCashBasisPostings(postings: LedgerPosting[], invoices: Invoice[], bills: Bill[]): LedgerPosting[] {
  const deferredTransactionIds = new Set<string>();
  for (const invoice of invoices) {
    if (invoice.postedTransactionId) deferredTransactionIds.add(invoice.postedTransactionId);
  }
  for (const bill of bills) {
    if (bill.postedTransactionId) deferredTransactionIds.add(bill.postedTransactionId);
  }

  const postingDateByTransactionId = new Map<string, string>();
  for (const posting of postings) {
    if (!postingDateByTransactionId.has(posting.transactionId)) {
      postingDateByTransactionId.set(posting.transactionId, posting.postingDate);
    }
  }

  /** The specific income/expense account an entry transaction actually posted to, so a paid invoice/bill recognizes against the same account under cash basis (handles a per-item incomeAccountId, or the "Sales Income" fallback, identically -- both already show up in this transaction's own postings). */
  function categoryAccountIdForEntryTransaction(transactionId: string | undefined, entryType: LedgerPosting["entryType"]): string | undefined {
    if (!transactionId) return undefined;
    return postings.find((p) => p.transactionId === transactionId && p.entryType === entryType)?.accountId;
  }

  const undeferredPostings = postings.filter((p) => !deferredTransactionIds.has(p.transactionId));

  const recognizedOnPayment: LedgerPosting[] = [];
  for (const invoice of invoices) {
    const accountId = categoryAccountIdForEntryTransaction(invoice.postedTransactionId, "CREDIT");
    if (!accountId) continue;
    for (const payment of invoice.payments) {
      const paymentDate = postingDateByTransactionId.get(payment.transactionId);
      if (paymentDate) recognizedOnPayment.push(makeSyntheticPosting(payment.transactionId, accountId, "CREDIT", payment.amount, paymentDate));
    }
  }
  for (const bill of bills) {
    for (const payment of bill.payments) {
      const paymentDate = postingDateByTransactionId.get(payment.transactionId);
      if (paymentDate) recognizedOnPayment.push(makeSyntheticPosting(payment.transactionId, bill.categoryAccountId, "DEBIT", payment.amount, paymentDate));
    }
  }

  return [...undeferredPostings, ...recognizedOnPayment];
}

let syntheticPostingCounter = 0;
function makeSyntheticPosting(
  transactionId: string,
  accountId: string,
  entryType: LedgerPosting["entryType"],
  amount: number,
  postingDate: string
): LedgerPosting {
  syntheticPostingCounter += 1;
  return {
    id: `cash-basis-recognition-${syntheticPostingCounter}`,
    transactionId,
    accountId,
    entryType,
    amount,
    currency: "USD",
    exchangeRate: 1,
    postingDate,
    fiscalPeriod: postingDate.slice(0, 7),
    reconciliationStatus: "UNRECONCILED",
    status: "POSTED",
    createdAt: new Date().toISOString()
  };
}

// ── Report compare + columnar statements (PLAINGL_FEATURES_TO_IMPLEMENT.md #3) ──
// Both modes reuse the same single-period computation, just fed a different
// date range: "compare" runs it once more against a shifted range, "columnar"
// runs it once per sub-period. Mirrors PlainGL's balances()-as-shared-primitive
// approach (plaingl/lib/beancount/report.ts).

function computeNetIncome(
  postings: LedgerPosting[],
  accountById: Map<string, Account>,
  from: string,
  to: string
): number {
  const incomeCategories = new Set(["INCOME", "OTHER_INCOME"]);
  const expenseCategories = new Set(["EXPENSE", "OTHER_EXPENSE"]);
  let incomeTotal = 0;
  let expenseTotal = 0;
  filterByDate(postings, from, to).forEach((posting) => {
    const account = accountById.get(posting.accountId);
    if (!account) return;
    const impact = signedImpact(account, posting);
    if (incomeCategories.has(account.category)) incomeTotal += impact;
    if (expenseCategories.has(account.category)) expenseTotal += impact;
  });
  return incomeTotal - expenseTotal;
}

type BSTotals = {
  bankAccounts: { name: string; amount: number }[];
  totalBankAccounts: number;
  otherCurrentAssets: { name: string; amount: number }[];
  totalOtherCurrentAssets: number;
  totalCurrentAssets: number;
  fixedAssets: { name: string; amount: number }[];
  totalFixedAssets: number;
  totalAssets: number;
  liabilities: { name: string; amount: number }[];
  totalLiabilities: number;
  equityRows: { name: string; amount: number }[];
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  netIncome: number;
};

function computeBalanceSheet(
  accounts: Account[],
  accountById: Map<string, Account>,
  postings: LedgerPosting[],
  netIncomeFrom: string,
  asOfDate: string
): BSTotals {
  const resolvedAsOf = asOfDate || isoDate(new Date());
  const asOfPostings = postings.filter((p) => p.status === "POSTED" && p.postingDate <= resolvedAsOf);

  const balances = new Map<string, number>();
  accounts.forEach((a) => balances.set(a.id, a.openingBalance ?? 0));
  asOfPostings.forEach((posting) => {
    const account = accountById.get(posting.accountId);
    if (!account) return;
    balances.set(posting.accountId, (balances.get(posting.accountId) ?? 0) + signedImpact(account, posting));
  });

  const realAccountNames = new Set(accounts.map((a) => a.name));

  const byCategory = (categories: Set<Account["category"]>) => {
    const rows = accounts.filter((a) => categories.has(a.category)).map((a) => ({ name: a.name, amount: balances.get(a.id) ?? 0 }));
    // A real parent account with zero balance of its own (e.g. "Coding
    // Services" when all its money posts to "Coding Services:By Hector M
    // Garcia") needs a row seeded so buildHierarchyRows below has
    // something to nest its active children under -- but only when a
    // child actually has a nonzero balance, so a branch with no activity
    // anywhere in it still doesn't show up as a stray $0.00 row.
    const activeNames = rows.filter((r) => Math.abs(r.amount) > 0.0001).map((r) => r.name);
    const neededParents = neededParentNames(activeNames, realAccountNames);
    return rows
      .filter((r) => Math.abs(r.amount) > 0.0001 || neededParents.has(r.name))
      .sort((a, b) => a.name.localeCompare(b.name));
  };

  const bankAccounts = byCategory(new Set(["BANK"]));
  // Accounts Receivable and Other Current Assets shown as their own rows --
  // otherwise their balance is silently folded into "Total for Current
  // Assets" with no line item to explain it (e.g. once Invoices/Bills post
  // real AR/AP, as of Phase 1.5 Steps 3 & 7).
  const otherCurrentAssets = byCategory(new Set(["ACCOUNTS_RECEIVABLE", "OTHER_CURRENT_ASSET"]));
  const currentAssets = byCategory(new Set(["BANK", "ACCOUNTS_RECEIVABLE", "OTHER_CURRENT_ASSET"]));
  // FIXED_ASSET is a distinct top-level section (Equipment, Vehicles, ...),
  // not part of Current Assets -- also previously missing entirely, same
  // "silently drop a whole category" bug as Accounts Payable below.
  const fixedAssets = byCategory(new Set(["FIXED_ASSET"]));
  // ACCOUNTS_PAYABLE must be included here -- without it, a company with any
  // unpaid bill has a Balance Sheet where Assets != Liabilities + Equity,
  // which should never happen in double-entry accounting.
  const liabilities = byCategory(new Set(["ACCOUNTS_PAYABLE", "CREDIT_CARD", "LONG_TERM_LIABILITY", "OTHER_CURRENT_LIABILITY"]));
  const equityRows = byCategory(new Set(["EQUITY"]));

  const totalBankAccounts = bankAccounts.reduce((s, r) => s + r.amount, 0);
  const totalOtherCurrentAssets = otherCurrentAssets.reduce((s, r) => s + r.amount, 0);
  const totalCurrentAssets = currentAssets.reduce((s, r) => s + r.amount, 0);
  const totalFixedAssets = fixedAssets.reduce((s, r) => s + r.amount, 0);
  const totalAssets = totalCurrentAssets + totalFixedAssets;
  const totalLiabilities = liabilities.reduce((s, r) => s + r.amount, 0);
  const totalEquityWithoutNetIncome = equityRows.reduce((s, r) => s + r.amount, 0);
  const netIncome = computeNetIncome(postings, accountById, netIncomeFrom, resolvedAsOf);
  const totalEquity = totalEquityWithoutNetIncome + netIncome;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

  return {
    bankAccounts,
    totalBankAccounts,
    otherCurrentAssets,
    totalOtherCurrentAssets,
    totalCurrentAssets,
    fixedAssets,
    totalFixedAssets,
    totalAssets,
    liabilities,
    totalLiabilities,
    equityRows,
    totalEquity,
    totalLiabilitiesAndEquity,
    netIncome
  };
}

// Only the true period granularities support columnar mode — the rest of
// REPORT_DISPLAY_COLUMNS_OPTIONS (customer/employee/product_service/vendor)
// is a different, not-yet-built feature (columnar-by-dimension); selecting
// one of those falls back to the normal single-column view, same as "none".
type Granularity = "weeks" | "months" | "quarter" | "years";
const COLUMNAR_GRANULARITIES = new Set<string>(["weeks", "months", "quarter", "years"]);

// Same reasoning for compareTo: only the prior-period-style options describe
// the "$ and % change vs. another period" feature from the spec. The
// percent_row/percent_column/percent_expense/percent_income options are a
// different QBO feature (% of a total elsewhere in the same statement) and
// are left inert, same as "none".
const COMPARE_PERIOD_MODES = new Set<string>([
  "previous_year",
  "previous_period",
  "year_to_date",
  "previous_year_to_date"
]);

function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00`);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

function shiftYears(iso: string, years: number): string {
  const date = new Date(`${iso}T00:00:00`);
  date.setFullYear(date.getFullYear() + years);
  return isoDate(date);
}

function periodLengthDays(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

function compareRangeFor(
  compareTo: string,
  from: string,
  to: string
): { from: string; to: string; label: string } | null {
  if (!from || !to || !COMPARE_PERIOD_MODES.has(compareTo)) return null;

  switch (compareTo) {
    case "previous_year":
      return { from: shiftYears(from, -1), to: shiftYears(to, -1), label: "Previous Year" };
    case "previous_period": {
      const length = periodLengthDays(from, to);
      return { from: shiftDate(from, -length), to: shiftDate(to, -length), label: "Previous Period" };
    }
    case "year_to_date": {
      const year = to.slice(0, 4);
      return { from: `${year}-01-01`, to, label: "Year-to-Date" };
    }
    case "previous_year_to_date": {
      const priorTo = shiftYears(to, -1);
      const year = priorTo.slice(0, 4);
      return { from: `${year}-01-01`, to: priorTo, label: "Prior Year-to-Date" };
    }
    default:
      return null;
  }
}

// Calendar-aligned sub-periods across [from, to], clipped to the requested
// range at the edges (e.g. "months" from Jan 15 starts its first column at
// Jan 15, not Jan 1). Capped so a huge date range can't blow up the table.
const MAX_COLUMNAR_PERIODS = 60;

function buildPeriods(from: string, to: string, granularity: Granularity): { from: string; to: string; label: string }[] {
  if (!from || !to) return [];
  const rangeStart = new Date(`${from}T00:00:00`);
  const rangeEnd = new Date(`${to}T00:00:00`);
  if (rangeStart > rangeEnd) return [];

  let unitStart: Date =
    granularity === "weeks"
      ? new Date(rangeStart)
      : granularity === "months"
        ? new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1)
        : granularity === "quarter"
          ? new Date(rangeStart.getFullYear(), Math.floor(rangeStart.getMonth() / 3) * 3, 1)
          : new Date(rangeStart.getFullYear(), 0, 1);

  const periods: { from: string; to: string; label: string }[] = [];

  while (unitStart <= rangeEnd && periods.length < MAX_COLUMNAR_PERIODS) {
    let unitEnd: Date;
    let label: string;

    if (granularity === "weeks") {
      unitEnd = new Date(unitStart);
      unitEnd.setDate(unitEnd.getDate() + 6);
      label = unitStart.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } else if (granularity === "months") {
      unitEnd = new Date(unitStart.getFullYear(), unitStart.getMonth() + 1, 0);
      label = unitStart.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    } else if (granularity === "quarter") {
      unitEnd = new Date(unitStart.getFullYear(), unitStart.getMonth() + 3, 0);
      label = `Q${Math.floor(unitStart.getMonth() / 3) + 1} ${unitStart.getFullYear()}`;
    } else {
      unitEnd = new Date(unitStart.getFullYear(), 11, 31);
      label = `${unitStart.getFullYear()}`;
    }

    const clippedFrom = unitStart < rangeStart ? rangeStart : unitStart;
    const clippedTo = unitEnd > rangeEnd ? rangeEnd : unitEnd;
    periods.push({ from: isoDate(clippedFrom), to: isoDate(clippedTo), label });

    unitStart = new Date(unitEnd);
    unitStart.setDate(unitStart.getDate() + 1);
  }

  return periods;
}

function percentChange(current: number, compare: number): number {
  if (compare === 0) return current === 0 ? 0 : 100;
  return ((current - compare) / Math.abs(compare)) * 100;
}

export function ReportsPage({ reportType }: ReportsPageProps) {
  return (
    <Suspense fallback={null}>
      <ReportsPageInner reportType={reportType} />
    </Suspense>
  );
}

function ReportsPageInner({ reportType }: ReportsPageProps) {
  const services = useMemo(() => getServiceContainer(), []);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [reportPeriod, setReportPeriod] = useState<ReportPeriodPreset>(() => parseReportPeriod(searchParams));
  const [fromDate, setFromDate] = useState(() =>
    parseReportPeriod(searchParams) === "custom" ? searchParams.get("from") ?? "" : ""
  );
  const [toDate, setToDate] = useState(() =>
    parseReportPeriod(searchParams) === "custom" ? searchParams.get("to") ?? "" : ""
  );
  const [accountingMethod, setAccountingMethod] = useState<AccountingMethod>(() => {
    if (!searchParams.get("accountingMethod") && typeof window !== "undefined") { const p = loadOptions().reportPreset; if (p.enabled) return p.method; }
    return parseAccountingMethod(searchParams);
  });
  // (the preset's dates, comparison and collapse apply once, when the report first loads without its own dates)
  const [displayColumnsBy, setDisplayColumnsBy] = useState<string>(() => parseDisplayColumnsBy(searchParams));
  const [compareTo, setCompareTo] = useState<string>(() => parseCompareTo(searchParams));
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [postings, setPostings] = useState<LedgerPosting[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    income: true,
    expenses: true,
    bs_assets: true,
    bs_liabilities_equity: true,
    bs_liabilities: true,
    bs_equity: true,
  });
  const [collapsedAccounts, setCollapsedAccounts] = useState<Set<string>>(new Set());
  const [drillSection, setDrillSection] = useState<DrillSection | null>(null);
  const drillOldestFirst = useMemo(() => (typeof window === "undefined" ? false : loadOptions().reportPreset.drillOldestFirst), []);
  // RIGHTTOOL #300 Force Debit/Credit Totals in New Detail Reports
  const drillDebitCredit = useMemo(() => (typeof window === "undefined" ? false : loadOptions().reportPreset.drillDebitCredit), []);
  const drillHide = useMemo(() => (typeof window === "undefined" ? [] : loadOptions().reportPreset.drillHide), []);
  // RightTool report presets (Options page): the defaults a report opens with.
  const reportPreset = useMemo(() => (typeof window === "undefined" ? null : loadOptions().reportPreset), []);
  const [settings, setSettings] = useState<ReportSettings>(() => (reportPreset?.enabled ? { ...DEFAULT_REPORT_SETTINGS, data: { ...DEFAULT_REPORT_SETTINGS.data, negativeRed: reportPreset.negativeRed, negative: reportPreset.negative, showRows: reportPreset.showRows, showColumns: reportPreset.showColumns, decimals: reportPreset.decimals } } : DEFAULT_REPORT_SETTINGS));
  const [customizing, setCustomizing] = useState(false);
  const [, setManagementReports] = useManagementReports();
  const [density, setDensity] = useState<Density>("compact");
  const [zoom, setZoom] = useState(100);
  const [tick, setTick] = useState(0);
  const [sortDesc, setSortDesc] = useState(() => (typeof window === "undefined" ? false : loadOptions().reportPreset.enabled && loadOptions().reportPreset.sortTotalDesc));
  // RIGHTTOOL #188 Batch Edit Inside Reports
  // RIGHTTOOL #212 Memo and Description Updating Tool
  // RightTool "Batch edit inside reports": tick drill-down rows, then change their memo or payee together.
  const [pickedTxns, setPickedTxns] = useState<Set<string>>(new Set());
  const [batchField, setBatchField] = useState<"memo" | "payee">("memo");
  const [batchText, setBatchText] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  async function applyBatchEdit() {
    setBatchBusy(true);
    let done = 0;
    for (const id of pickedTxns) {
      try {
        const t = await services.transactionService.getTransactionById(id);
        await services.transactionService.updateTransaction(id, { transactionDate: t.transactionDate, dueDate: t.dueDate, referenceNumber: t.referenceNumber, memo: batchField === "memo" ? batchText : t.memo, payee: batchField === "payee" ? batchText : t.payee, accountLabel: t.accountLabel, paymentMethod: t.paymentMethod, details: t.details, sourceAccountId: t.sourceAccountId, postings: t.postings } as never);
        done += 1;
      } catch { /* counted below */ }
    }
    setBatchBusy(false);
    toast(done === pickedTxns.size ? { variant: "success", title: `${done} transaction${done === 1 ? "" : "s"} updated` } : { variant: "error", title: `Updated ${done} of ${pickedTxns.size}` });
    setPickedTxns(new Set());
    setBatchText("");
    setTick((n) => n + 1);
  }
  // Set after the first render: the time differs between the server and the browser.
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const customers = useCustomers();
  const vendors = useVendors();
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  // Save As / Run Presets and notes, kept per company in this browser.
  const reportKey = (domain: string) => (activeCompany ? companyScopedKey(activeCompany.name, domain) : `newgl:phase1:pending:${domain}`);
  const [savedReports, setSavedReports] = useCompanyData<SavedReport<SavedReportState>[]>(reportKey("saved-reports"), []);
  const [reportNotes, setReportNotes] = useCompanyData<Record<string, string>>(reportKey("report-notes"), {});
  const [noteOpen, setNoteOpen] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);

  function toggleSection(key: string) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleAccountCollapse(fullName: string) {
    setCollapsedAccounts((prev) => {
      const next = new Set(prev);
      next.has(fullName) ? next.delete(fullName) : next.add(fullName);
      return next;
    });
  }

  const SECTION_KEYS = [...PL_SECTION_KEYS, "bs_assets", "bs_liabilities_equity", "bs_liabilities", "bs_equity"];
  function toggleAllSections() {
    const anyOpen = SECTION_KEYS.some((key) => openSections[key] ?? true);
    setOpenSections(Object.fromEntries(SECTION_KEYS.map((key) => [key, !anyOpen])));
    setCollapsedAccounts(new Set());
  }

  // RightTool's landscape print: a one-off page rule that goes away again after printing.
  function printLandscape() {
    const style = document.createElement("style");
    style.textContent = "@page { size: landscape; }";
    document.head.append(style);
    const cleanup = () => { style.remove(); window.removeEventListener("afterprint", cleanup); };
    window.addEventListener("afterprint", cleanup);
    window.print();
  }

  const stepMemory = useRef<StepMemory>(null);
  function stepPeriod(delta: number) {
    if (!fromDate || !toDate) return;
    // RIGHTTOOL #264 Period Stepper ( Previous / Next Period)
    const next = stepRangeWithMemory(fromDate, toDate, reportPeriod, delta, stepMemory.current);
    stepMemory.current = next.memory;
    setReportPeriod("custom");
    setFromDate(next.from);
    setToDate(next.to);
  }

  useEffect(() => {
    if (reportPeriod === "custom") return;
    const range = dateRangeForPreset(reportPeriod);
    setFromDate(range.from);
    setToDate(range.to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
    services.ledgerService.listPostings().then(setPostings).catch(() => setPostings([]));
    // Only the P&L's Cash/Accrual split needs these (see buildCashBasisPostings) --
    // fetched here rather than in a heavier hook since reports are read-only.
    listInvoices().then(setInvoices).catch(() => setInvoices([]));
    listBills().then(setBills).catch(() => setBills([]));
    // Only the customer / vendor filter in Customize needs the payee of each transaction.
    services.transactionService.listTransactions({ status: "POSTED" }).then(setTransactions).catch(() => setTransactions([]));
    setGeneratedAt(new Date());
  }, [services, tick]);

  const reportQueryString = useMemo(
    () =>
      buildReportQueryString({ reportPeriod, fromDate, toDate, accountingMethod, displayColumnsBy, compareTo }),
    [reportPeriod, fromDate, toDate, accountingMethod, displayColumnsBy, compareTo]
  );

  useEffect(() => {
    const basePath = reportType === "profit_loss" ? "/reports/profit-loss" : "/reports/balance-sheet";
    const url = reportQueryString ? `${basePath}?${reportQueryString}` : basePath;
    router.replace(url, { scroll: false });
  }, [reportQueryString, reportType, router]);

  // RIGHTTOOL #47 Report Preset Button
  // RightTool "Run Presets": put the dates, comparison, number format and collapse from the Options page on this report now.
  function runReportPreset() {
    const p = loadOptions().reportPreset;
    if (p.period === "rolling_12") {
      const end = new Date(); end.setDate(0); // last day of last month
      const start = new Date(end.getFullYear(), end.getMonth() - 11, 1);
      setReportPeriod("custom"); setFromDate(isoDate(start)); setToDate(isoDate(end));
    } else if (p.period) handlePeriodChange(p.period);
    setSortDesc(p.sortTotalDesc);
    setDensity(p.density);
    setZoom(p.zoom);
    if (p.note.trim() && !reportNotes[reportType]) setReportNotes((cur) => ({ ...cur, [reportType]: p.note.trim() }));
    setCompareTo(p.compareTo);
    setAccountingMethod(p.method);
    setSettings((cur) => ({ ...cur, data: { ...cur.data, negativeRed: p.negativeRed, negative: p.negative, showRows: p.showRows, showColumns: p.showColumns, decimals: p.decimals } }));
    setOpenSections((cur) => Object.fromEntries(Object.keys(cur).map((k) => [k, !p.collapseRows])));
    toast({ variant: "success", title: "Report preset applied", description: "Change the preset on the Options page." });
  }

  function handlePeriodChange(value: string) {
    const preset = value as ReportPeriodPreset;
    setReportPeriod(preset);
    if (preset === "custom") return;
    const range = dateRangeForPreset(preset);
    setFromDate(range.from);
    setToDate(range.to);
  }

  function handleFromChange(value: string) {
    setReportPeriod("custom");
    setFromDate(value);
  }

  function handleToChange(value: string) {
    setReportPeriod("custom");
    setToDate(value);
  }

  // RIGHTTOOL #157 Right Click on Classic Reports to go to Register/Reclassify
  // RIGHTTOOL #247 Right Click Menu in Modern Reports
  // RightTool right-click on a number: view the transactions, or open that account's register.
  const [rowMenu, setRowMenu] = useState<{ row: HierarchyRow; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!rowMenu) return;
    const close = () => setRowMenu(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [rowMenu]);

  const accountById = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  // The Cash/Accrual toggle only changes Profit and Loss -- see
  // buildCashBasisPostings' doc comment. The Balance Sheet's own asset and
  // liability balances (Cash, Accounts Receivable/Payable, ...) are real
  // ledger facts independent of reporting method; a true cash-basis Balance
  // Sheet would also need to drop unpaid AR/AP from Assets/Liabilities
  // entirely (not just change Net Income), which is a materially bigger,
  // separate feature -- so it stays accrual-only for now, deliberately.
  const payees = useMemo(
    () =>
      payeeByTransaction(
        transactions,
        invoices,
        bills,
        new Map(customers.items.map((c) => [c.id, c.name])),
        new Map(vendors.items.map((v) => [v.id, v.name]))
      ),
    [transactions, invoices, bills, customers.items, vendors.items]
  );

  const plPostings = useMemo(() => {
    const { filterBy, filterValue } = settings.data;
    const tagged = (filterBy === "class" || filterBy === "location") && filterValue ? postingsByClassOrLocation(transactions, filterBy, filterValue) : null;
    const source = tagged ?? postings;
    const basis = accountingMethod === "cash" ? buildCashBasisPostings(source, invoices, bills) : source;
    return !tagged && filterBy && filterValue ? filterPostingsByPayee(basis, payees, filterValue) : basis;
  }, [accountingMethod, postings, transactions, invoices, bills, payees, settings.data]);
  const used = useMemo(() => usedClassesAndLocations(transactions), [transactions]);

  // The Balance Sheet takes the same filter, on the accrual lines. A filtered one leaves out the accounts' opening
  // balances, which belong to no class, location or contact.
  const [bsAccounts, bsPostings] = useMemo(() => {
    const { filterBy, filterValue } = settings.data;
    if (!filterBy || !filterValue) return [accounts, postings] as const;
    const filtered = filterBy === "class" || filterBy === "location" ? postingsByClassOrLocation(transactions, filterBy, filterValue) : filterPostingsByPayee(postings, payees, filterValue);
    return [accounts.map((a) => ({ ...a, openingBalance: 0 })), filtered] as const;
  }, [accounts, postings, transactions, payees, settings.data]);

  const rowMode = settings.data.showRows;
  const profitAndLossData = useMemo(
    () => computeProfitAndLoss(plPostings, accountById, fromDate, toDate, rowMode),
    [plPostings, accountById, fromDate, toDate, rowMode]
  );

  const balanceSheetData = useMemo(
    () => computeBalanceSheet(bsAccounts, accountById, bsPostings, fromDate, toDate),
    [bsAccounts, accountById, bsPostings, fromDate, toDate]
  );

  // Columnar mode wins over compare mode when both are selected, matching
  // PlainGL's StatementView (they're alternate views, not composable there).
  const isColumnar = COLUMNAR_GRANULARITIES.has(displayColumnsBy);
  const compareRange = isColumnar ? null : compareRangeFor(compareTo, fromDate, toDate);
  const isComparing = compareRange !== null;

  const columnarPeriods = useMemo(
    () => (isColumnar ? buildPeriods(fromDate, toDate, displayColumnsBy as Granularity) : []),
    [isColumnar, displayColumnsBy, fromDate, toDate]
  );

  const plColumnarPeriods = useMemo(
    () =>
      columnarPeriods.map((period) => ({
        ...period,
        data: computeProfitAndLoss(plPostings, accountById, period.from, period.to, rowMode)
      })),
    [columnarPeriods, plPostings, accountById, rowMode]
  );

  const bsColumnarPeriods = useMemo(
    () =>
      columnarPeriods.map((period) => ({
        ...period,
        data: computeBalanceSheet(bsAccounts, accountById, bsPostings, fromDate, period.to)
      })),
    [columnarPeriods, bsAccounts, accountById, bsPostings, fromDate]
  );

  const plCompareData = useMemo(
    () => (compareRange ? computeProfitAndLoss(plPostings, accountById, compareRange.from, compareRange.to, rowMode) : null),
    [compareRange, plPostings, accountById, rowMode]
  );

  const bsCompareData = useMemo(
    () =>
      compareRange
        ? computeBalanceSheet(bsAccounts, accountById, bsPostings, compareRange.from, compareRange.to)
        : null,
    [compareRange, bsAccounts, accountById, bsPostings]
  );

  // Multi-column view models, shared shape for compare and columnar so the
  // JSX below only branches once. Null when the report is single-column.
  // Which period columns to keep when "Show columns" is Active (some P&L activity) or Non-zero (a result other than 0).
  const keepPeriod = useMemo(() => {
    const plCategories = new Set(["INCOME", "EXPENSE", "OTHER_INCOME", "OTHER_EXPENSE"]);
    return plColumnarPeriods.map((period) => {
      if (settings.data.showColumns === "all") return true;
      if (settings.data.showColumns === "nonzero") return Math.abs(period.data.totals.netIncome) > 0.0001 || Math.abs(period.data.totals.income) > 0.0001 || Math.abs(period.data.totals.expenses) > 0.0001;
      return filterByDate(plPostings, period.from, period.to).some((posting) => plCategories.has(accountById.get(posting.accountId)?.category ?? ""));
    });
  }, [plColumnarPeriods, settings.data.showColumns, plPostings, accountById]);

  const plReport = useMemo(() => {
    if (isColumnar && plColumnarPeriods.length > 0) {
      const withTotal = settings.visual.totalColumn;
      const shown = plColumnarPeriods.map((_, i) => i).filter((i) => keepPeriod[i]);
      const columns: ReportValueColumn[] = [
        ...shown.map((i) => ({ key: `period-${i}`, format: "money" as const })),
        ...(withTotal ? [{ key: "total", format: "money" as const }] : [])
      ];
      const columnLabels = [...shown.map((i) => plColumnarPeriods[i].label), ...(withTotal ? ["Total"] : [])];
      // The Total adds up every period, including any hidden empty ones.
      const model = buildPlModel(plColumnarPeriods.map((p) => p.data), (values) => [
        ...shown.map((i) => values[i]),
        ...(withTotal ? [values.reduce((sum, v) => sum + v, 0)] : [])
      ]);
      return { columns, columnLabels, model };
    }
    if (isComparing && plCompareData && compareRange) {
      const columns: ReportValueColumn[] = [
        { key: "current", format: "money" },
        { key: "compare", format: "money" },
        { key: "change-amount", format: "money" },
        { key: "change-percent", format: "percent" }
      ];
      const columnLabels = [formatAsRange(fromDate, toDate), compareRange.label, "Change ($)", "Change (%)"];
      const model = buildPlModel([profitAndLossData, plCompareData], ([cur, cmp]) => [cur, cmp, cur - cmp, percentChange(cur, cmp)]);
      return { columns, columnLabels, model };
    }
    // Default: one "Total" column.
    return { columns: [{ key: "total", format: "money" }] as ReportValueColumn[], columnLabels: ["Total"], model: buildPlModel([profitAndLossData]) };
  }, [isColumnar, plColumnarPeriods, keepPeriod, settings.visual.totalColumn, isComparing, plCompareData, compareRange, profitAndLossData, fromDate, toDate]);

  const bsReport = useMemo(() => {
    if (isColumnar && bsColumnarPeriods.length > 0) {
      const columns: ReportValueColumn[] = bsColumnarPeriods.map((_, i) => ({
        key: `period-${i}`,
        format: "money" as const
      }));
      const columnLabels = bsColumnarPeriods.map((p) => p.label);
      return {
        columns,
        columnLabels,
        bankAccounts: buildHierarchyRowsMulti(bsColumnarPeriods.map((p) => p.data.bankAccounts)),
        otherCurrentAssets: buildHierarchyRowsMulti(bsColumnarPeriods.map((p) => p.data.otherCurrentAssets)),
        fixedAssets: buildHierarchyRowsMulti(bsColumnarPeriods.map((p) => p.data.fixedAssets)),
        liabilities: buildHierarchyRowsMulti(bsColumnarPeriods.map((p) => p.data.liabilities)),
        equityRows: buildHierarchyRowsMulti(bsColumnarPeriods.map((p) => p.data.equityRows)),
        totalBankAccounts: bsColumnarPeriods.map((p) => p.data.totalBankAccounts),
        totalOtherCurrentAssets: bsColumnarPeriods.map((p) => p.data.totalOtherCurrentAssets),
        totalCurrentAssets: bsColumnarPeriods.map((p) => p.data.totalCurrentAssets),
        totalFixedAssets: bsColumnarPeriods.map((p) => p.data.totalFixedAssets),
        totalAssets: bsColumnarPeriods.map((p) => p.data.totalAssets),
        totalLiabilities: bsColumnarPeriods.map((p) => p.data.totalLiabilities),
        totalEquity: bsColumnarPeriods.map((p) => p.data.totalEquity),
        totalLiabilitiesAndEquity: bsColumnarPeriods.map((p) => p.data.totalLiabilitiesAndEquity),
        netIncome: bsColumnarPeriods.map((p) => p.data.netIncome)
      };
    }
    if (isComparing && bsCompareData && compareRange) {
      const columns: ReportValueColumn[] = [
        { key: "current", format: "money" },
        { key: "compare", format: "money" },
        { key: "change-amount", format: "money" },
        { key: "change-percent", format: "percent" }
      ];
      const columnLabels = [`As of ${toDate}`, `As of ${compareRange.to}`, "Change ($)", "Change (%)"];
      const withChange = (cur: number, cmp: number) => [cur, cmp, cur - cmp, percentChange(cur, cmp)];
      const rowsWithChange = (rows: ReturnType<typeof buildHierarchyRowsMulti>) =>
        rows.map((r) => ({ ...r, values: withChange(r.values[0], r.values[1]) }));
      return {
        columns,
        columnLabels,
        bankAccounts: rowsWithChange(buildHierarchyRowsMulti([balanceSheetData.bankAccounts, bsCompareData.bankAccounts])),
        otherCurrentAssets: rowsWithChange(
          buildHierarchyRowsMulti([balanceSheetData.otherCurrentAssets, bsCompareData.otherCurrentAssets])
        ),
        fixedAssets: rowsWithChange(buildHierarchyRowsMulti([balanceSheetData.fixedAssets, bsCompareData.fixedAssets])),
        liabilities: rowsWithChange(buildHierarchyRowsMulti([balanceSheetData.liabilities, bsCompareData.liabilities])),
        equityRows: rowsWithChange(buildHierarchyRowsMulti([balanceSheetData.equityRows, bsCompareData.equityRows])),
        totalBankAccounts: withChange(balanceSheetData.totalBankAccounts, bsCompareData.totalBankAccounts),
        totalOtherCurrentAssets: withChange(balanceSheetData.totalOtherCurrentAssets, bsCompareData.totalOtherCurrentAssets),
        totalCurrentAssets: withChange(balanceSheetData.totalCurrentAssets, bsCompareData.totalCurrentAssets),
        totalFixedAssets: withChange(balanceSheetData.totalFixedAssets, bsCompareData.totalFixedAssets),
        totalAssets: withChange(balanceSheetData.totalAssets, bsCompareData.totalAssets),
        totalLiabilities: withChange(balanceSheetData.totalLiabilities, bsCompareData.totalLiabilities),
        totalEquity: withChange(balanceSheetData.totalEquity, bsCompareData.totalEquity),
        totalLiabilitiesAndEquity: withChange(
          balanceSheetData.totalLiabilitiesAndEquity,
          bsCompareData.totalLiabilitiesAndEquity
        ),
        netIncome: withChange(balanceSheetData.netIncome, bsCompareData.netIncome)
      };
    }
    const columns: ReportValueColumn[] = [{ key: "total", format: "money" }];
    return {
      columns,
      columnLabels: ["Total"],
      bankAccounts: buildHierarchyRowsMulti([balanceSheetData.bankAccounts]),
      otherCurrentAssets: buildHierarchyRowsMulti([balanceSheetData.otherCurrentAssets]),
      fixedAssets: buildHierarchyRowsMulti([balanceSheetData.fixedAssets]),
      liabilities: buildHierarchyRowsMulti([balanceSheetData.liabilities]),
      equityRows: buildHierarchyRowsMulti([balanceSheetData.equityRows]),
      totalBankAccounts: [balanceSheetData.totalBankAccounts],
      totalOtherCurrentAssets: [balanceSheetData.totalOtherCurrentAssets],
      totalCurrentAssets: [balanceSheetData.totalCurrentAssets],
      totalFixedAssets: [balanceSheetData.totalFixedAssets],
      totalAssets: [balanceSheetData.totalAssets],
      totalLiabilities: [balanceSheetData.totalLiabilities],
      totalEquity: [balanceSheetData.totalEquity],
      totalLiabilitiesAndEquity: [balanceSheetData.totalLiabilitiesAndEquity],
      netIncome: [balanceSheetData.netIncome]
    };
  }, [isColumnar, bsColumnarPeriods, isComparing, bsCompareData, compareRange, balanceSheetData, toDate]);

  const reportLabel = reportType === "profit_loss" ? "Profit and Loss" : "Balance Sheet";

  // Pre-compute transactions for every account in the drill section (no extra API calls)
  const drillSectionTransactions = useMemo<Map<string, DrillTransaction[]>>(() => {
    if (!drillSection) return new Map();
    const map = new Map<string, DrillTransaction[]>();
    for (const row of drillSection.rows) {
      const list = getTransactionsForAccount(row.name, postings, accounts, fromDate, toDate);
      map.set(row.name, drillOldestFirst ? [...list].sort((a, b) => a.date.localeCompare(b.date)) : list);
    }
    return map;
  }, [drillSection, postings, accounts, fromDate, toDate, drillOldestFirst]);

  const isPl = reportType === "profit_loss";
  // RIGHTTOOL #214 See Reconcile Dates in Balance Sheet
  // RightTool "Reconcile dates in Balance Sheet": the last statement date next to each bank and card account.
  const [reconciledNotes, setReconciledNotes] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (isPl) return setReconciledNotes(new Map());
    let cancelled = false;
    const targets = accounts.filter((a) => a.category === "BANK" || a.category === "CREDIT_CARD");
    Promise.all(targets.map((a) => getReconciliationSetup(a.id).then((s) => [a.name, s.lastStatementEndingDate ? `reconciled through ${s.lastStatementEndingDate.slice(5, 7)}/${s.lastStatementEndingDate.slice(8, 10)}/${s.lastStatementEndingDate.slice(0, 4)}` : "never reconciled"] as const).catch(() => null)))
      .then((pairs) => { if (!cancelled) setReconciledNotes(new Map(pairs.filter((p): p is readonly [string, string] => p !== null))); });
    return () => { cancelled = true; };
  }, [isPl, accounts]);
  const companyName = activeCompany ? activeCompany.label || activeCompany.name : "";
  const basisLabel = isPl && accountingMethod === "cash" ? "Cash basis" : "Accrual basis";
  const { visual } = settings;
  const alignClass = { left: "text-left", center: "text-center", right: "text-right" } as const;

  // Rows are plain numbers and totals carry the currency symbol, as in QuickBooks; Customize decides the rest.
  const formatRow: FormatValue = (value, kind) =>
    kind === "percent"
      ? { text: `${value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, negative: false }
      : (() => {
          const shown = formatReportAmount(value, settings, false);
          return { text: shown.text, negative: shown.negative && settings.data.negativeRed };
        })();

  function reportRows(): string[][] {
    return tableRef.current ? tableToRows(tableRef.current) : [];
  }
  function exportCsv() {
    const rows = reportRows();
    if (rows.length === 0) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([rowsToCsv([[companyName], [reportLabel], [isPl ? formatAsRange(fromDate, toDate) : `As of ${formatAsRange("", toDate)}`], [], ...rows])], { type: "text/csv" }));
    link.download = `${reportLabel.replace(/\s+/g, "_")}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  function addToManagement() {
    const rows = reportRows();
    if (rows.length === 0) return toast({ variant: "info", title: "There is nothing in this report to add" });
    const period = isPl ? formatAsRange(fromDate, toDate) : `As of ${formatAsRange("", toDate)}`;
    setManagementReports((current) => [...current, { id: crypto.randomUUID(), title: reportLabel, period, rows, addedAt: new Date().toISOString() }]);
    toast({ variant: "success", title: "Added to Management reports" });
  }
  function emailReport() {
    const rows = reportRows();
    if (rows.length === 0) return;
    const period = isPl ? formatAsRange(fromDate, toDate) : `As of ${formatAsRange("", toDate)}`;
    setEmailRequest({
      kind: "REPORT",
      subject: `${reportLabel} - ${companyName}`,
      message: `Hello,\n\nHere is the ${reportLabel} report (${period}).`,
      summary: `${reportLabel}, ${period}`,
      html: reportRowsHtml([companyName, reportLabel, period], rows)
    });
  }
  async function copyReport() {
    try {
      await navigator.clipboard.writeText(rowsToTsv(reportRows()));
      toast({ variant: "success", title: "Report copied to the clipboard" });
    } catch {
      toast({ variant: "error", title: "The report couldn't be copied" });
    }
  }
  const allCollapsed = SECTION_KEYS.every((key) => openSections[key] === false);

  const titleBlock = (
    <div className={`mb-4 ${alignClass[visual.headerAlign]}`}>
      {(visual.headerLayout === "company"
        ? [visual.companyName && <h2 key="c" className="text-[22px] font-semibold text-[var(--color-text-global)]">{companyName}</h2>, visual.reportTitle && <p key="t" className="text-base text-[var(--color-text-primary)]">{reportLabel}</p>]
        : [visual.reportTitle && <h2 key="t" className="text-[22px] font-semibold text-[var(--color-text-global)]">{reportLabel}</h2>, visual.companyName && <p key="c" className="text-base text-[var(--color-text-primary)]">{companyName}</p>]
      )}
      {visual.reportPeriod ? <p className="font-medium text-[var(--color-text-primary)]">{isPl ? formatAsRange(fromDate, toDate) : `As of ${formatAsRange("", toDate)}`}</p> : null}
    </div>
  );

  const prepared = generatedAt ? preparedText(generatedAt, { date: visual.datePrepared, time: visual.timePrepared }) : "";
  const { filterBy: filteredBy, filterValue: filteredTo } = settings.data;
  const footer = (
    <>
    {filteredBy && filteredTo ? (
      <p className="mt-4 text-xs text-[var(--color-icon-secondary)]">
        Filtered by {filteredBy}: {filteredTo}.
        {!isPl && filteredBy === "class" ? " Class is recorded on lines only, so a Balance Sheet by class need not balance." : ""}
      </p>
    ) : null}
    {/* RIGHTTOOL #49 Preset Internal Footnote (Not Modern Reports) */}
    {loadOptions().reportPreset.footnote.trim() ? <p data-testid="report-footnote" className="mt-4 text-sm italic text-[var(--color-text-primary)] print:hidden">{loadOptions().reportPreset.footnote}</p> : null}
    {reportNotes[reportType] && !noteOpen ? <p className="mt-6 whitespace-pre-wrap rounded border border-[var(--color-divider-tertiary)] p-3 text-[var(--color-text-primary)]">{reportNotes[reportType]}</p> : null}
    {noteOpen ? (
      <div className="mt-6 print:hidden">
        <label htmlFor="report-note" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Note on this report (printed with it)</label>
        <textarea id="report-note" value={reportNotes[reportType] ?? ""} onChange={(event) => setReportNotes((current) => ({ ...current, [reportType]: event.target.value }))} rows={3} className="w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] p-2 text-sm" />
        <button type="button" onClick={() => setNoteOpen(false)} className="mt-2 text-sm font-medium text-[var(--color-qbo-link)]">Done</button>
      </div>
    ) : null}
    <div className={`mt-6 flex items-center gap-10 text-[var(--color-icon-secondary)] ${visual.footerAlign === "center" ? "justify-center" : visual.footerAlign === "right" ? "justify-end" : "justify-start"}`}>
      <button type="button" onClick={() => setNoteOpen((v) => !v)} className="flex items-center gap-1.5 text-[var(--color-qbo-link)] print:hidden">{reportNotes[reportType] ? "Edit note" : "Add note"}</button>
      <span>{[visual.basis ? basisLabel : "", prepared].filter(Boolean).join("  |  ")}</span>
    </div>
    </>
  );

  const tableClass = [
    "w-full border-collapse text-sm",
    visual.bandedRows ? "[&_tr.report-row:nth-child(even)]:bg-[var(--color-report-row-alt)]" : "",
    visual.borders === "none" ? "[&_tr]:!border-0 [&_td]:!border-0" : "",
    visual.borders === "all" ? "[&_td]:border [&_td]:border-[var(--color-divider-tertiary)] [&_th]:border [&_th]:border-[var(--color-divider-tertiary)]" : "",
    density === "comfortable" ? "[&_td]:!py-2.5" : ""
  ].join(" ");

  const tabs = (
    <div role="tablist" aria-label="Report type" className="mt-4 flex items-center gap-1 border-b border-[var(--color-divider-tertiary)]">
      {REPORT_NAV_ITEMS.map((item) => {
        const isActive = item.type === reportType;
        const href = reportQueryString ? `${item.href}?${reportQueryString}` : item.href;
        return (
          <Link
            key={item.type}
            href={href}
            role="tab"
            aria-selected={isActive}
            aria-current={isActive ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
              isActive ? "border-[var(--color-ui-primary)] text-[var(--color-text-primary)]" : "border-transparent text-[var(--color-icon-secondary)] hover:text-[var(--color-text-primary)]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );

  return (
    <ReportSettingsContext.Provider value={settings}>
    <ReportFormatContext.Provider value={formatRow}>
    <ReportRowNotesContext.Provider value={reconciledNotes}>
    <ReportRowMenuContext.Provider value={(row, x, y) => setRowMenu({ row, x, y })}>
    <ReportSortContext.Provider value={sortDesc}>
    <main className="tw-override main bg-[var(--color-container-background-primary)] text-sm text-[var(--color-text-primary)]">
      <ReportHeaderBar
        period={reportPeriod}
        from={fromDate}
        to={toDate}
        onPeriod={handlePeriodChange}
        onFrom={handleFromChange}
        onTo={handleToChange}
        onStep={stepPeriod}
        method={isPl ? accountingMethod : undefined}
        onMethod={isPl ? setAccountingMethod : undefined}
        moreOptions={
          <>
            <div>
              <p className="mb-1 text-[11px] text-[var(--color-icon-secondary)]">Display columns by</p>
              <SelectField value={displayColumnsBy} onChange={setDisplayColumnsBy} options={REPORT_DISPLAY_COLUMNS_OPTIONS} placeholder="Select" allowCustomValue={false} optionSize="sm" />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-[var(--color-icon-secondary)]">Compare to</p>
              <SelectField value={compareTo} onChange={setCompareTo} options={REPORT_COMPARE_TO_OPTIONS} placeholder="Select Period" allowCustomValue={false} optionSize="sm" />
            </div>
          </>
        }
        actions={[
          // RIGHTTOOL #210 Report Actions in Modern Reports
          // RIGHTTOOL #55 Export Reports to CSV
          { label: "Export Report to CSV", onSelect: exportCsv },
          // RIGHTTOOL #11 Hide Sub-Rows Button
          { label: allCollapsed ? "Expand All Rows" : "Collapse All Rows", onSelect: toggleAllSections },
          { label: "Copy Report to Clipboard", onSelect: () => void copyReport() },
          { label: "Print", onSelect: () => window.print() },
          { label: "Print Landscape", onSelect: () => printLandscape() },
          { label: "Run my report preset", onSelect: runReportPreset },
          { label: sortDesc ? "Sort accounts A to Z" : "Sort accounts by total (biggest first)", onSelect: () => setSortDesc((v) => !v) },
          // RIGHTTOOL #30 Hide Sub-Columns Button (Summary Reports)
          { label: settings.visual.totalColumn ? "Hide Total column" : "Show Total column", onSelect: () => setSettings({ ...settings, visual: { ...settings.visual, totalColumn: !settings.visual.totalColumn } }) },
          // RIGHTTOOL #209 Open accompanying P&L or Balance Sheet
          { label: "Reports side by side", onSelect: () => router.push("/split-reports") },
          { label: "Saved reports", onSelect: () => router.push("/saved-reports") },
          ...(reportType === "balance_sheet" ? [{ label: "Adjustment tools", onSelect: () => router.push("/adjustments") }] : []),
          { label: isPl ? "Open Balance Sheet (same dates)" : "Open Profit and Loss (same dates)", onSelect: () => router.push(`${isPl ? "/reports/balance-sheet" : "/reports/profit-loss"}${reportQueryString ? `?${reportQueryString}` : ""}`) }
        ]}
        onCustomize={() => setCustomizing(true)}
        presets={reportsOfType(savedReports, reportType).map((r) => ({ id: r.id, name: r.name }))}
        onSaveAs={(name) => {
          setSavedReports((current) => saveReport(current, { name, reportType, state: { reportPeriod, fromDate, toDate, accountingMethod, displayColumnsBy, compareTo, settings, density } }, localId(), new Date().toISOString()));
          toast({ variant: "success", title: `Saved as "${name}"`, description: "Find it under Run Presets." });
        }}
        onRunPreset={(id) => {
          const saved = savedReports.find((r) => r.id === id)?.state;
          if (!saved) return;
          setReportPeriod(saved.reportPeriod);
          setFromDate(saved.fromDate);
          setToDate(saved.toDate);
          setAccountingMethod(saved.accountingMethod);
          setDisplayColumnsBy(saved.displayColumnsBy);
          setCompareTo(saved.compareTo);
          setSettings(saved.settings);
          setDensity(saved.density);
        }}
        onDeletePreset={(id) => setSavedReports((current) => removeReport(current, id))}
        onRenamePreset={(id, name) => setSavedReports((current) => current.map((r) => (r.id === id ? { ...r, name } : r)))}
        onUpdatePreset={(id) => { setSavedReports((current) => current.map((r) => (r.id === id ? { ...r, state: { reportPeriod, fromDate, toDate, accountingMethod, displayColumnsBy, compareTo, settings, density } } : r))); toast({ variant: "success", title: "Saved report updated" }); }}
      >
        {tabs}
      </ReportHeaderBar>

      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      <section className="page-content">
      <section className="report-print-card mx-auto mt-8 w-full max-w-[1000px] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-6 pb-6 pt-4 shadow-sm" style={{ zoom: zoom / 100 }}>
        <ReportCardToolbar
          density={density}
          zoom={zoom}
          onDensity={setDensity}
          onZoom={setZoom}
          sisterHref={isPl ? "/reports/balance-sheet" : "/reports/profit-loss"}
          sisterLabel={isPl ? "Open Balance Sheet" : "Open Profit and Loss"}
          onRefresh={() => setTick((n) => n + 1)}
          onToggleAll={toggleAllSections}
          onPrint={() => window.print()}
          onExport={exportCsv}
          onEmail={emailReport}
          onAddToManagement={addToManagement}
        />

        {titleBlock}

        {/* ── Detail view (replaces the summary table when a section is drilled into) ── */}
        {drillSection !== null ? (
          <>
            {/* Back navigation */}
            <div className="mb-5 flex items-center gap-2 border-b border-[var(--color-divider-tertiary)] pb-3">
              <button
                type="button"
                onClick={() => setDrillSection(null)}
                className="flex items-center gap-1.5 text-sm text-[var(--color-link-text)] hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Summary
              </button>
              <span className="text-[var(--color-icon-secondary)]">›</span>
              <span className="text-sm text-[var(--color-icon-secondary)]">{drillSection.reportLabel}</span>
              <span className="text-[var(--color-icon-secondary)]">›</span>
              <span className="text-sm font-medium text-[var(--color-text-primary)]">{drillSection.label}</span>
            </div>

            {pickedTxns.size > 0 ? (
              <div className="mb-4 flex flex-wrap items-center gap-3 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 text-sm">
                <span className="font-medium">{pickedTxns.size} selected</span>
                <select aria-label="Field to change" value={batchField} onChange={(e) => setBatchField(e.target.value as "memo" | "payee")} className="h-8 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2"><option value="memo">Set memo to</option><option value="payee">Set payee to</option></select>
                <input aria-label="New text" value={batchText} onChange={(e) => setBatchText(e.target.value)} className="h-8 w-64 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2" />
                <button type="button" disabled={batchBusy} onClick={() => void applyBatchEdit()} className="rounded border border-[var(--color-divider-tertiary)] px-3 py-1 font-medium hover:bg-[var(--color-container-background-secondary)] disabled:opacity-50">{batchBusy ? "Applying..." : "Apply"}</button>
                <button type="button" onClick={() => setPickedTxns(new Set())} className="text-[var(--color-link-text)] hover:underline">Clear</button>
              </div>
            ) : null}
            {/* One block per account in the section */}
            {drillSection.rows.map((row) => {
              const txns = drillSectionTransactions.get(row.name) ?? [];
              const displayName = row.name.replace(/:/g, " › ");
              return (
                <div key={row.name} className="mb-7">
                  {/* Account header */}
                  <div className="flex items-baseline justify-between border-b-2 border-[var(--color-divider-tertiary)] pb-1 mb-1">
                    <span className="font-semibold text-[var(--color-text-primary)]">{displayName}</span>
                    <span className="font-semibold text-[var(--color-text-primary)]">{formatMoney(Math.abs(row.amount))}</span>
                  </div>

                  {txns.length === 0 ? (
                    <p className="py-2 text-xs text-[var(--color-text-disabled)]">No transactions in this period.</p>
                  ) : (
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
                          <th className="w-8 px-3 py-1" />
                          {drillHide.includes("date") ? null : <th className="px-3 py-1 text-left font-medium text-[var(--color-text-primary)]">Date</th>}
                          {drillHide.includes("description") ? null : <th className="px-3 py-1 text-left font-medium text-[var(--color-text-primary)]">Description</th>}
                          {drillHide.includes("ref") ? null : <th className="px-3 py-1 text-left font-medium text-[var(--color-text-primary)]">Ref #</th>}
                          {drillDebitCredit ? <><th className="px-3 py-1 text-right font-medium text-[var(--color-text-primary)]">Debit</th><th className="px-3 py-1 text-right font-medium text-[var(--color-text-primary)]">Credit</th></> : <th className="px-3 py-1 text-right font-medium text-[var(--color-text-primary)]">Amount</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {txns.map((txn) => (
                          <tr key={txn.transactionId} className="border-b border-[var(--color-container-background-secondary)]">
                            <td className="px-3 py-1"><input type="checkbox" aria-label="Select transaction" checked={pickedTxns.has(txn.transactionId)} onChange={() => setPickedTxns((cur) => { const next = new Set(cur); if (next.has(txn.transactionId)) next.delete(txn.transactionId); else next.add(txn.transactionId); return next; })} /></td>
                            {drillHide.includes("date") ? null : <td className="px-3 py-1 text-[var(--color-text-primary)]">{formatDate(txn.date)}</td>}
                            {drillHide.includes("description") ? null : <td className="px-3 py-1 text-[var(--color-text-primary)]">{txn.memo || "—"}</td>}
                            {drillHide.includes("ref") ? null : <td className="px-3 py-1 text-[var(--color-text-disabled)]">{txn.referenceNumber || "—"}</td>}
                            {drillDebitCredit ? (() => { const creditNormal = isCreditNormalCategory(accounts.find((a) => a.name === row.name)?.category ?? "BANK"); const debit = creditNormal ? txn.amount < 0 : txn.amount > 0; return <><td className="px-3 py-1 text-right text-[var(--color-text-primary)]">{debit ? formatMoney(Math.abs(txn.amount)) : ""}</td><td className="px-3 py-1 text-right text-[var(--color-text-primary)]">{debit ? "" : formatMoney(Math.abs(txn.amount))}</td></>; })() : <td className="px-3 py-1 text-right text-[var(--color-text-primary)]">{formatMoney(Math.abs(txn.amount))}</td>}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-[var(--color-divider-tertiary)]">
                          <td colSpan={4 - drillHide.length} className="px-3 py-1 font-semibold text-[var(--color-text-primary)]">
                            Total
                          </td>
                          <td className="px-3 py-1 text-right font-semibold text-[var(--color-text-primary)]">
                            {formatMoney(Math.abs(row.amount))}
                          </td>
                          {drillDebitCredit ? <td /> : null}
                        </tr>
                      </tfoot>
                    </table>
                  )}
                </div>
              );
            })}

            {/* Section grand total */}
            <div className="mt-2 flex items-baseline justify-between border-t-2 border-[var(--color-divider-tertiary)] pt-2">
              <span className="font-bold text-[var(--color-text-primary)]">Total {drillSection.label}</span>
              <span className="font-bold text-[var(--color-text-primary)]">{formatMoney(Math.abs(drillSection.total))}</span>
            </div>
          </>

        ) : reportType === "profit_loss" ? (
          /* ── Profit & Loss summary table ── */
          <table ref={tableRef} className={tableClass}>
            <ProfitLossTable
              model={plReport.model}
              columns={plReport.columns}
              columnLabels={plReport.columnLabels}
              settings={settings}
              openSections={openSections}
              collapsedAccounts={collapsedAccounts}
              onToggleSection={toggleSection}
              onToggleAccount={toggleAccountCollapse}
              onDrill={(section, label) =>
                setDrillSection({
                  label,
                  reportLabel,
                  rows: profitAndLossData.rows[section],
                  total: profitAndLossData.totals[section]
                })
              }
            />
          </table>

        ) : (
          /* ── Balance Sheet summary table ── */
          <table ref={tableRef} className={tableClass}>
            <thead>
              <tr className="border-y border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
                <th className="px-3 py-1 text-left font-medium text-[var(--color-text-primary)]"> </th>
                {bsReport.columnLabels.map((label, i) => (
                  <th key={bsReport.columns[i].key} className="px-3 py-1 text-right font-medium text-[var(--color-text-primary)]">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Assets — collapsible */}
              <ReportSection
                label="Assets"
                isOpen={openSections.bs_assets ?? true}
                onToggle={() => toggleSection("bs_assets")}
                valueColumnCount={bsReport.columns.length}
              >
                <tr className="border-b border-[var(--color-container-background-secondary)]">
                  <td className="px-4 py-1 font-medium text-[var(--color-text-primary)]">Current Assets</td>
                  <td colSpan={bsReport.columns.length} />
                </tr>
                <tr className="border-b border-[var(--color-container-background-secondary)]">
                  <td className="px-6 py-1 font-medium text-[var(--color-text-primary)]">Bank Accounts</td>
                  <td colSpan={bsReport.columns.length} />
                </tr>
                <ReportAccountRows
                  rows={bsReport.bankAccounts}
                  columns={bsReport.columns}
                  collapsedNames={collapsedAccounts}
                  rowKeyPrefix="bank"
                  baseIndentRem={2}
                  onToggleCollapse={toggleAccountCollapse}
                  onDrillAmount={() => setDrillSection({
                    label: "Bank Accounts",
                    reportLabel,
                    rows: balanceSheetData.bankAccounts,
                    total: balanceSheetData.totalBankAccounts,
                  })}
                />
                <tr className="border-b border-[var(--color-container-background-secondary)]">
                  <td className="px-6 py-1 font-semibold text-[var(--color-text-primary)]">Total for Bank Accounts</td>
                  <ReportValueCells values={bsReport.totalBankAccounts} columns={bsReport.columns} />
                </tr>
                <ReportAccountRows
                  rows={bsReport.otherCurrentAssets}
                  columns={bsReport.columns}
                  collapsedNames={collapsedAccounts}
                  rowKeyPrefix="other-current-asset"
                  baseIndentRem={2}
                  onToggleCollapse={toggleAccountCollapse}
                  onDrillAmount={() => setDrillSection({
                    label: "Other Current Assets",
                    reportLabel,
                    rows: balanceSheetData.otherCurrentAssets,
                    total: balanceSheetData.totalOtherCurrentAssets,
                  })}
                />
                <tr className="border-b border-[var(--color-container-background-secondary)]">
                  <td className="px-4 py-1 font-semibold text-[var(--color-text-primary)]">Total for Current Assets</td>
                  <ReportValueCells values={bsReport.totalCurrentAssets} columns={bsReport.columns} />
                </tr>
                {bsReport.fixedAssets.length > 0 ? (
                  <>
                    <tr className="border-b border-[var(--color-container-background-secondary)]">
                      <td className="px-4 py-1 font-medium text-[var(--color-text-primary)]">Fixed Assets</td>
                      <td colSpan={bsReport.columns.length} />
                    </tr>
                    <ReportAccountRows
                      rows={bsReport.fixedAssets}
                      columns={bsReport.columns}
                      collapsedNames={collapsedAccounts}
                      rowKeyPrefix="fixed-asset"
                      baseIndentRem={2}
                      onToggleCollapse={toggleAccountCollapse}
                      onDrillAmount={() => setDrillSection({
                        label: "Fixed Assets",
                        reportLabel,
                        rows: balanceSheetData.fixedAssets,
                        total: balanceSheetData.totalFixedAssets,
                      })}
                    />
                    <tr className="border-b border-[var(--color-container-background-secondary)]">
                      <td className="px-4 py-1 font-semibold text-[var(--color-text-primary)]">Total for Fixed Assets</td>
                      <ReportValueCells values={bsReport.totalFixedAssets} columns={bsReport.columns} />
                    </tr>
                  </>
                ) : null}
                <tr className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="px-3 py-1 font-semibold text-[var(--color-text-primary)]">Total for Assets</td>
                  <ReportValueCells values={bsReport.totalAssets} columns={bsReport.columns} />
                </tr>
              </ReportSection>

              {/* Liabilities and Equity — collapsible, with two nested collapsible sub-sections */}
              <ReportSection
                label="Liabilities and Equity"
                isOpen={openSections.bs_liabilities_equity ?? true}
                onToggle={() => toggleSection("bs_liabilities_equity")}
                valueColumnCount={bsReport.columns.length}
              >
                <ReportSection
                  label="Liabilities"
                  isOpen={openSections.bs_liabilities ?? true}
                  onToggle={() => toggleSection("bs_liabilities")}
                  headerClassName="bg-[var(--color-container-background-secondary)]"
                  valueColumnCount={bsReport.columns.length}
                >
                  <ReportAccountRows
                    rows={bsReport.liabilities}
                    columns={bsReport.columns}
                    collapsedNames={collapsedAccounts}
                    rowKeyPrefix="liability"
                    onToggleCollapse={toggleAccountCollapse}
                    onDrillAmount={() => setDrillSection({
                      label: "Liabilities",
                      reportLabel,
                      rows: balanceSheetData.liabilities,
                      total: balanceSheetData.totalLiabilities,
                    })}
                  />
                  <tr className="border-b border-[var(--color-container-background-secondary)]">
                    <td className="px-4 py-1 font-semibold text-[var(--color-text-primary)]">Total for Liabilities</td>
                    <ReportValueCells values={bsReport.totalLiabilities} columns={bsReport.columns} />
                  </tr>
                </ReportSection>

                <ReportSection
                  label="Equity"
                  isOpen={openSections.bs_equity ?? true}
                  onToggle={() => toggleSection("bs_equity")}
                  headerClassName="bg-[var(--color-container-background-secondary)]"
                  valueColumnCount={bsReport.columns.length}
                >
                  <ReportAccountRows
                    rows={bsReport.equityRows}
                    columns={bsReport.columns}
                    collapsedNames={collapsedAccounts}
                    rowKeyPrefix="equity"
                    onToggleCollapse={toggleAccountCollapse}
                    onDrillAmount={() => setDrillSection({
                      label: "Equity",
                      reportLabel,
                      rows: balanceSheetData.equityRows,
                      total: balanceSheetData.totalEquity,
                    })}
                  />
                  <tr className="border-b border-[var(--color-container-background-secondary)]">
                    <td className="px-6 py-1 text-[var(--color-text-primary)]">Net Income</td>
                    <ReportValueCells values={bsReport.netIncome} columns={bsReport.columns} />
                  </tr>
                  <tr className="border-b border-[var(--color-container-background-secondary)]">
                    <td className="px-4 py-1 font-semibold text-[var(--color-text-primary)]">Total for Equity</td>
                    <ReportValueCells values={bsReport.totalEquity} columns={bsReport.columns} />
                  </tr>
                </ReportSection>

                <tr className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="px-3 py-1 font-semibold text-[var(--color-text-primary)]">Total for Liabilities and Equity</td>
                  <ReportValueCells values={bsReport.totalLiabilitiesAndEquity} columns={bsReport.columns} />
                </tr>
              </ReportSection>
            </tbody>
          </table>
        )}

        {footer}
      </section>
      </section>

      {customizing ? (
        <ReportCustomizePanel
          settings={settings}
          customerNames={customers.items.map((c) => c.name).sort((a, b) => a.localeCompare(b))}
          vendorNames={vendors.items.map((v) => v.name).sort((a, b) => a.localeCompare(b))}
          classNames={used.classes}
          locationNames={used.locations}
          hasTitles={isPl}
          hasFilters
          onApply={(next) => { setSettings(next); setCustomizing(false); }}
          onClose={() => setCustomizing(false)}
        />
      ) : null}
    </main>
    {rowMenu ? (() => {
      const account = accounts.find((a) => a.name === rowMenu.row.label || a.name === rowMenu.row.fullName);
      return (
        <ul role="menu" style={{ left: Math.min(rowMenu.x, window.innerWidth - 220), top: rowMenu.y }} className="fixed z-[200] w-52 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 text-sm shadow-lg">
          <li className="px-3 py-1 text-xs text-[var(--color-icon-secondary)]">{rowMenu.row.label}</li>
          {account ? <li><button type="button" role="menuitem" onClick={() => router.push(`/register?accountId=${account.id}`)} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-action-passive-subtle-hover)]">Open register</button></li> : <li className="px-3 py-1.5 text-[var(--color-icon-secondary)]">No register for this row</li>}
          <li><button type="button" role="menuitem" onClick={() => window.open(account ? `/register?accountId=${account.id}` : "#", "_blank")} disabled={!account} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-40">Open register in a new tab</button></li>
        </ul>
      );
    })() : null}
    </ReportSortContext.Provider>
    </ReportRowMenuContext.Provider>
    </ReportRowNotesContext.Provider>
    </ReportFormatContext.Provider>
    </ReportSettingsContext.Provider>
  );
}
