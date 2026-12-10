import type { Transaction } from "@/modules/accounting/domain/models";

export const MATCH_WINDOW_DAYS = 14;

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const cents = (value: number) => Math.round(value * 100);

type BankRow = { date: string; spent?: number; received?: number };

/**
 * Posted transactions that could be the same money as a bank line: they moved the same amount through this
 * bank account in the same direction, within a couple of weeks of the bank date. Nearest dates first.
 * `taken` are transactions another bank line already matched or created.
 */
export function findMatches(row: BankRow, transactions: Transaction[], bankAccountId: string, taken: ReadonlySet<string>): Transaction[] {
  const amount = row.received ?? row.spent;
  if (!amount) return [];
  const direction = row.received ? "DEBIT" : "CREDIT";
  const bankDay = dayNumber(row.date);
  return transactions
    .filter((txn) => {
      if (txn.status !== "POSTED" || txn.reversedAt || taken.has(txn.id)) return false;
      if (Math.abs(dayNumber(txn.transactionDate) - bankDay) > MATCH_WINDOW_DAYS) return false;
      const onBank = txn.postings.filter((p) => p.accountId === bankAccountId);
      const net = onBank.reduce((sum, p) => sum + (p.type === direction ? cents(p.amount) : -cents(p.amount)), 0);
      return net === cents(amount);
    })
    .sort((a, b) => Math.abs(dayNumber(a.transactionDate) - bankDay) - Math.abs(dayNumber(b.transactionDate) - bankDay));
}
