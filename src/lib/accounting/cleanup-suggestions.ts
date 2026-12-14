import type { Account, Transaction } from "@/modules/accounting/domain/models";

export type CleanupSuggestion = { kind: "unused" | "duplicate"; accounts: Account[] };

// The app posts to these by itself, so they are never offered for removal.
const NEEDED_CATEGORIES = new Set<Account["category"]>(["ACCOUNTS_RECEIVABLE", "ACCOUNTS_PAYABLE", "EQUITY"]);
const NEEDED_NAMES = new Set(["sales tax payable", "undeposited funds", "cash"]);

const leaf = (name: string) => name.slice(name.lastIndexOf(":") + 1).trim().toLowerCase();

/** What a cleanup could tidy: accounts nothing was ever posted to, and accounts that share a name. */
export function cleanupSuggestions(accounts: Account[], transactions: Pick<Transaction, "postings">[]): CleanupSuggestion[] {
  const active = accounts.filter((a) => a.status !== "ARCHIVED");
  const used = new Set(transactions.flatMap((t) => t.postings.map((p) => p.accountId)));
  const hasSubaccounts = (account: Account) => active.some((other) => other.name.startsWith(`${account.name}:`));
  const unused = active.filter(
    (a) => !used.has(a.id) && Math.abs(a.currentBalance) < 0.005 && !a.locked && !hasSubaccounts(a) && !NEEDED_CATEGORIES.has(a.category) && !NEEDED_NAMES.has(leaf(a.name))
  );
  const byName = new Map<string, Account[]>();
  for (const account of active) byName.set(leaf(account.name), [...(byName.get(leaf(account.name)) ?? []), account]);
  return [
    ...[...byName.values()].filter((same) => same.length > 1).map((same) => ({ kind: "duplicate" as const, accounts: same })),
    ...unused.map((account) => ({ kind: "unused" as const, accounts: [account] }))
  ];
}
