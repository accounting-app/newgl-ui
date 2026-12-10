import type { Account, CreateTransactionInput, Transaction } from "@/modules/accounting/domain/models";

const SPLIT_FREE_TYPES: ReadonlySet<Transaction["type"]> = new Set(["EXPENSE", "CHECK"]);
const CATEGORY_KINDS: ReadonlySet<Account["category"]> = new Set(["EXPENSE", "OTHER_EXPENSE"]);

/** The one expense line of an expense or check, when it has exactly one (a split or a different kind of transaction has none). */
export function singleCategoryLine(txn: Pick<Transaction, "type" | "status" | "postings">, accounts: Map<string, Pick<Account, "category">>) {
  if (!SPLIT_FREE_TYPES.has(txn.type) || txn.status !== "POSTED") return null;
  const lines = txn.postings.filter((p) => CATEGORY_KINDS.has(accounts.get(p.accountId)?.category as Account["category"]));
  return lines.length === 1 && txn.postings.length === 2 ? lines[0] : null;
}

/** The update that puts a transaction's one expense line on another account; everything else stays as saved. */
export function recategorizeBody(txn: Transaction, accounts: Map<string, Pick<Account, "category">>, accountId: string): Omit<CreateTransactionInput, "type" | "reconcileStatus"> | null {
  const line = singleCategoryLine(txn, accounts);
  if (!line || !CATEGORY_KINDS.has(accounts.get(accountId)?.category as Account["category"])) return null;
  return {
    transactionDate: txn.transactionDate,
    dueDate: txn.dueDate,
    referenceNumber: txn.referenceNumber,
    memo: txn.memo,
    payee: txn.payee,
    accountLabel: txn.accountLabel,
    paymentMethod: txn.paymentMethod,
    details: txn.details,
    sourceAccountId: txn.sourceAccountId,
    postings: txn.postings.map((p) => ({ accountId: p === line ? accountId : p.accountId, type: p.type, amount: p.amount, description: p.description, details: p.details }))
  };
}
