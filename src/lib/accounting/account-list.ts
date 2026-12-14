import { ACCOUNT_TYPE_ORDER } from "@/constants/ui";
import { orderedChartRows } from "@/lib/accounting/chart-move";
import type { Account } from "@/modules/accounting/domain/models";

// Income and expense accounts have no running balance of their own.
const NO_BALANCE = new Set<Account["category"]>(["INCOME", "EXPENSE", "OTHER_INCOME", "OTHER_EXPENSE"]);

export type AccountListRow = { account: Account; balance: number | null };

/**
 * The Account List report: active accounts by type, in Chart of accounts order. As in QuickBooks,
 * only balance sheet accounts carry a balance.
 */
export function accountListRows(accounts: Account[]): AccountListRow[] {
  const active = accounts.filter((account) => account.status !== "ARCHIVED");
  return ACCOUNT_TYPE_ORDER.flatMap((category) =>
    orderedChartRows(active.filter((account) => account.category === category)).map(({ account }) => ({
      account,
      balance: NO_BALANCE.has(category) ? null : account.currentBalance
    }))
  );
}

/** The Account List's own choices, which Save As keeps. A blank type shows every type. */
export type AccountListView = { category: string; sort: "chart" | "name" | "balance" };

export const DEFAULT_ACCOUNT_LIST_VIEW: AccountListView = { category: "", sort: "chart" };

export function viewAccountList<T extends { account: { name: string; category: string }; balance: number | null }>(rows: T[], view: AccountListView): T[] {
  const shown = view.category ? rows.filter((row) => row.account.category === view.category) : [...rows];
  if (view.sort === "name") return shown.sort((a, b) => a.account.name.localeCompare(b.account.name));
  // Largest first; accounts with no balance column go last.
  if (view.sort === "balance") return shown.sort((a, b) => (b.balance ?? -Infinity) - (a.balance ?? -Infinity));
  return shown;
}
