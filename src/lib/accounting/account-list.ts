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
