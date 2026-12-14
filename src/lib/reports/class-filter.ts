import type { LedgerPosting, Transaction } from "@/modules/accounting/domain/models";

export type ClassOrLocation = { by: "class" | "location"; value: string };

/**
 * The posted transactions of one class or one location (case does not matter), each cut down to the matching lines.
 * Class is kept on each line; location on the transaction, unless a line names its own (a journal entry can).
 * Neither is on the ledger posting itself.
 */
export function transactionsByClassOrLocation(transactions: Transaction[], by: "class" | "location", value: string): Transaction[] {
  const wanted = value.trim().toLowerCase();
  const matches = (found: string | undefined) => (found ?? "").trim().toLowerCase() === wanted;
  return transactions
    .filter((txn) => txn.status === "POSTED")
    .map((txn) => ({ ...txn, postings: txn.postings.filter((line) => matches(by === "class" ? line.details?.class : line.details?.location ?? txn.details?.location)) }))
    .filter((txn) => txn.postings.length > 0);
}

/** The same lines as ledger postings, for the reports that add those up. */
export function postingsByClassOrLocation(transactions: Transaction[], by: "class" | "location", value: string): LedgerPosting[] {
  return transactionsByClassOrLocation(transactions, by, value).flatMap((txn) =>
    txn.postings.map((line, index) => ({ id: `${txn.id}:${index}`, transactionId: txn.id, accountId: line.accountId, entryType: line.type, amount: line.amount, postingDate: txn.transactionDate, status: "POSTED" }) as LedgerPosting)
  );
}

/** The classes and locations used on any transaction, for the filter's choices. */
export function usedClassesAndLocations(transactions: Transaction[]): { classes: string[]; locations: string[] } {
  const classes = new Set<string>();
  const locations = new Set<string>();
  for (const txn of transactions) {
    if (txn.details?.location) locations.add(txn.details.location);
    for (const line of txn.postings) {
      if (line.details?.class) classes.add(line.details.class);
      if (line.details?.location) locations.add(line.details.location);
    }
  }
  return { classes: [...classes].sort(), locations: [...locations].sort() };
}
