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
export function findMatches(row: BankRow, transactions: Transaction[], bankAccountId: string, taken: ReadonlySet<string>, windowDays = MATCH_WINDOW_DAYS): Transaction[] {
  const amount = row.received ?? row.spent;
  if (!amount) return [];
  const direction = row.received ? "DEBIT" : "CREDIT";
  const bankDay = dayNumber(row.date);
  return transactions
    .filter((txn) => {
      if (txn.status !== "POSTED" || txn.reversedAt || taken.has(txn.id)) return false;
      if (Math.abs(dayNumber(txn.transactionDate) - bankDay) > windowDays) return false;
      const onBank = txn.postings.filter((p) => p.accountId === bankAccountId);
      const net = onBank.reduce((sum, p) => sum + (p.type === direction ? cents(p.amount) : -cents(p.amount)), 0);
      return net === cents(amount);
    })
    .sort((a, b) => Math.abs(dayNumber(a.transactionDate) - bankDay) - Math.abs(dayNumber(b.transactionDate) - bankDay));
}

/**
 * Two or three transactions that together make up the bank line (one deposit of several payments). Same direction,
 * account and date window as findMatches. At most `limit` groups, the ones nearest the bank date first.
 */
export function findCombinedMatches(row: BankRow, transactions: Transaction[], bankAccountId: string, taken: ReadonlySet<string>, limit = 3, windowDays = MATCH_WINDOW_DAYS): Transaction[][] {
  const amount = row.received ?? row.spent;
  if (!amount) return [];
  const direction = row.received ? "DEBIT" : "CREDIT";
  const bankDay = dayNumber(row.date);
  const target = cents(amount);
  const distance = (txn: Transaction) => Math.abs(dayNumber(txn.transactionDate) - bankDay);
  const candidates = transactions
    .filter((txn) => txn.status === "POSTED" && !txn.reversedAt && !taken.has(txn.id) && distance(txn) <= windowDays)
    .map((txn) => ({ txn, net: txn.postings.filter((p) => p.accountId === bankAccountId).reduce((sum, p) => sum + (p.type === direction ? cents(p.amount) : -cents(p.amount)), 0) }))
    .filter((c) => c.net > 0 && c.net < target)
    .sort((a, b) => distance(a.txn) - distance(b.txn))
    .slice(0, 40); // keeps the search small on a busy account

  const groups: Transaction[][] = [];
  const search = (from: number, picked: Transaction[], sum: number) => {
    for (let i = from; i < candidates.length && groups.length < limit; i++) {
      const next = sum + candidates[i]!.net;
      if (next === target && picked.length >= 1) groups.push([...picked, candidates[i]!.txn]);
      else if (next < target && picked.length < 2) search(i + 1, [...picked, candidates[i]!.txn], next);
    }
  };
  search(0, [], 0);
  return groups;
}
