import type { Account } from "@/modules/accounting/domain/models";
import { findPayableAccount } from "@/lib/accounting/receivables";

/** The journal lines that clear what a vendor is owed (positive) or owes us (negative) against Retained Earnings. */
export function inactiveAdjustment(accounts: Account[], balance: number): { postings: { accountId: string; type: "DEBIT" | "CREDIT"; amount: number }[] } | { problem: string } {
  const amount = Math.round(Math.abs(balance) * 100) / 100;
  if (amount <= 0) return { problem: "There is no balance to adjust." };
  const payable = findPayableAccount(accounts);
  const equity = accounts.find((a) => a.category === "EQUITY" && a.name === "Retained Earnings" && a.status === "ACTIVE") ?? accounts.find((a) => a.category === "EQUITY" && /retained earnings/i.test(a.name));
  if (!payable) return { problem: "There is no Accounts Payable account to adjust." };
  if (!equity) return { problem: "There is no Retained Earnings account to use as the other side." };
  return {
    postings: balance > 0
      ? [{ accountId: payable.id, type: "DEBIT", amount }, { accountId: equity.id, type: "CREDIT", amount }]
      : [{ accountId: payable.id, type: "CREDIT", amount }, { accountId: equity.id, type: "DEBIT", amount }]
  };
}

type Posts = { transactionService: { createTransaction: (input: never) => Promise<{ id: string }>; postTransaction: (id: string) => Promise<unknown> } };

/** Posts the adjusting journal entry for a vendor made inactive. Returns a message when it could not, otherwise null. */
export async function clearVendorBalance(services: unknown, accounts: Account[], vendorName: string, balance: number, today: string): Promise<string | null> {
  const plan = inactiveAdjustment(accounts, balance);
  if ("problem" in plan) return plan.problem;
  const { transactionService } = services as Posts;
  const entry = await transactionService.createTransaction({
    type: "JOURNAL_ENTRY",
    transactionDate: today,
    payee: vendorName,
    memo: `Adjusting entry: ${vendorName} made inactive`,
    accountLabel: "Retained Earnings",
    postings: plan.postings.map((p) => ({ ...p, details: { name: vendorName } }))
  } as never);
  await transactionService.postTransaction(entry.id);
  return null;
}
