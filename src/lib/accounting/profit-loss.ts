import { buildHierarchyRowsMulti, neededParentNames, type HierarchyRowWithValues } from "@/lib/accounting/account-hierarchy";
import { DEBIT_NORMAL_CATEGORIES } from "@/modules/accounting/domain/accounting-reports";
import type { Account, LedgerPosting } from "@/modules/accounting/domain/models";

// Profit and Loss the way QuickBooks lays it out:
//   Income - Cost of Goods Sold = Gross Profit
//   Gross Profit - Expenses = Net Operating Income
//   Net Operating Income + Other Income - Other Expenses = Net Income
// An account is Cost of Goods Sold when it is an Expense whose detail type says so ("... - COS", "... - COGS").

export type PLRow = { name: string; amount: number };
export type PLSectionKey = "income" | "cogs" | "expenses" | "otherIncome" | "otherExpenses";
export type PLTotalKey = "income" | "cogs" | "grossProfit" | "expenses" | "netOperating" | "otherIncome" | "otherExpenses" | "netOther" | "netIncome";
/** Which account rows to list: those with activity in the period, every account, or only those with a non-zero amount. */
export type RowMode = "active" | "all" | "nonzero";

export type PLData = { rows: Record<PLSectionKey, PLRow[]>; totals: Record<PLTotalKey, number> };

export const PL_SECTION_KEYS: PLSectionKey[] = ["income", "cogs", "expenses", "otherIncome", "otherExpenses"];
export const PL_TOTAL_KEYS: PLTotalKey[] = ["income", "cogs", "grossProfit", "expenses", "netOperating", "otherIncome", "otherExpenses", "netOther", "netIncome"];

const COGS_DETAIL = /\bcogs\b|\bcos\b|cost of goods/i;

export function isCogsAccount(account: Pick<Account, "category" | "subtype">): boolean {
  return account.category === "EXPENSE" && COGS_DETAIL.test(account.subtype ?? "");
}

function sectionOf(account: Account): PLSectionKey | null {
  if (account.category === "INCOME") return "income";
  if (account.category === "OTHER_INCOME") return "otherIncome";
  if (account.category === "OTHER_EXPENSE") return "otherExpenses";
  if (account.category === "EXPENSE") return isCogsAccount(account) ? "cogs" : "expenses";
  return null;
}

export function filterByDate(postings: LedgerPosting[], from: string, to: string): LedgerPosting[] {
  return postings.filter((posting) => {
    if (posting.status !== "POSTED") return false;
    if (from && posting.postingDate < from) return false;
    if (to && posting.postingDate > to) return false;
    return true;
  });
}

export function signedImpact(account: Account, posting: LedgerPosting): number {
  if (DEBIT_NORMAL_CATEGORIES.has(account.category)) {
    return posting.entryType === "DEBIT" ? posting.amount : -posting.amount;
  }
  return posting.entryType === "CREDIT" ? posting.amount : -posting.amount;
}

export function computeProfitAndLoss(
  postings: LedgerPosting[],
  accountById: Map<string, Account>,
  from: string,
  to: string,
  rowMode: RowMode = "active"
): PLData {
  const amounts: Record<PLSectionKey, Map<string, number>> = {
    income: new Map(), cogs: new Map(), expenses: new Map(), otherIncome: new Map(), otherExpenses: new Map()
  };
  const all = [...accountById.values()];
  const realNames = new Set(all.map((account) => account.name));

  for (const posting of filterByDate(postings, from, to)) {
    const account = accountById.get(posting.accountId);
    const section = account ? sectionOf(account) : null;
    if (!account || !section) continue;
    amounts[section].set(account.name, (amounts[section].get(account.name) ?? 0) + signedImpact(account, posting));
  }

  if (rowMode === "all") {
    for (const account of all) {
      const section = sectionOf(account);
      if (section && account.status !== "ARCHIVED" && !amounts[section].has(account.name)) amounts[section].set(account.name, 0);
    }
  }

  const rows = {} as Record<PLSectionKey, PLRow[]>;
  for (const key of PL_SECTION_KEYS) {
    const map = amounts[key];
    // A real parent with no postings of its own still needs a row to hang its active children on.
    const parents = neededParentNames([...map.keys()], realNames);
    parents.forEach((name) => map.set(name, map.get(name) ?? 0));
    rows[key] = [...map.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .filter((row) => rowMode !== "nonzero" || Math.abs(row.amount) > 0.0001 || parents.has(row.name))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  const sum = (key: PLSectionKey) => rows[key].reduce((total, row) => total + row.amount, 0);
  const income = sum("income");
  const cogs = sum("cogs");
  const expenses = sum("expenses");
  const otherIncome = sum("otherIncome");
  const otherExpenses = sum("otherExpenses");
  const grossProfit = income - cogs;
  const netOperating = grossProfit - expenses;
  const netOther = otherIncome - otherExpenses;
  return { rows, totals: { income, cogs, grossProfit, expenses, netOperating, otherIncome, otherExpenses, netOther, netIncome: netOperating + netOther } };
}

export type PLModel = {
  rows: Record<PLSectionKey, HierarchyRowWithValues[]>;
  totals: Record<PLTotalKey, number[]>;
};

/**
 * One value per report column. `datas` is one PLData per period (or [current, compared]); `columns` turns one row's
 * per-period values into the columns shown (e.g. adds a Total, or the change amount and percent).
 */
export function buildPlModel(datas: PLData[], columns: (values: number[]) => number[] = (values) => values): PLModel {
  const rows = {} as PLModel["rows"];
  for (const key of PL_SECTION_KEYS) {
    rows[key] = buildHierarchyRowsMulti(datas.map((data) => data.rows[key])).map((row) => ({ ...row, values: columns(row.values) }));
  }
  const totals = {} as PLModel["totals"];
  for (const key of PL_TOTAL_KEYS) totals[key] = columns(datas.map((data) => data.totals[key]));
  return { rows, totals };
}
