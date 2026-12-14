import type { LedgerPosting, Transaction } from "@/modules/accounting/domain/models";

/**
 * The postings of one class or one location (case does not matter). Class is kept on each line and location on the
 * transaction, and neither is on the ledger posting itself, so these are built from the posted transactions.
 */
export function postingsByClassOrLocation(transactions: Transaction[], by: "class" | "location", value: string): LedgerPosting[] {
  const wanted = value.trim().toLowerCase();
  const matches = (found: string | undefined) => (found ?? "").trim().toLowerCase() === wanted;
  return transactions
    .filter((txn) => txn.status === "POSTED" && (by === "class" || matches(txn.details?.location)))
    .flatMap((txn) =>
      txn.postings
        .filter((line) => by === "location" || matches(line.details?.class))
        .map((line, index) => ({ id: `${txn.id}:${index}`, transactionId: txn.id, accountId: line.accountId, entryType: line.type, amount: line.amount, postingDate: txn.transactionDate, status: "POSTED" }) as LedgerPosting)
    );
}

/** The classes and locations used on any transaction, for the filter's choices. */
export function usedClassesAndLocations(transactions: Transaction[]): { classes: string[]; locations: string[] } {
  const classes = new Set<string>();
  const locations = new Set<string>();
  for (const txn of transactions) {
    if (txn.details?.location) locations.add(txn.details.location);
    for (const line of txn.postings) if (line.details?.class) classes.add(line.details.class);
  }
  return { classes: [...classes].sort(), locations: [...locations].sort() };
}
