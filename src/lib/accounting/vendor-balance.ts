// What you owe a vendor, worked out from the ledger the way QuickBooks does: every posted
// transaction filed under the vendor's name adds its credits to Accounts Payable (a bill) and
// subtracts its debits (a payment). A payment with no bill behind it leaves a negative balance.

type PayableTxn = {
  payee?: string;
  status: string;
  postings: { accountId: string; type: "DEBIT" | "CREDIT"; amount: number }[];
};

const keyOf = (name: string) => name.trim().toLowerCase();

// Which side raises the balance: credits for Accounts Payable (what you owe), debits for Accounts
// Receivable (what you are owed). The customer screens use the same math with "DEBIT".
export type BalanceSide = "CREDIT" | "DEBIT";

/** Signed balance per payee name (lower-cased): positive = owed to the vendor, negative = paid too much. */
export function payableBalanceByPayee(transactions: PayableTxn[], isPayableAccount: (accountId: string) => boolean, side: BalanceSide = "CREDIT"): Map<string, number> {
  const cents = new Map<string, number>();
  for (const txn of transactions) {
    const name = txn.payee?.trim();
    if (!name || txn.status !== "POSTED") continue;
    let delta = 0;
    for (const posting of txn.postings) {
      if (!isPayableAccount(posting.accountId)) continue;
      const value = Math.round(posting.amount * 100);
      delta += posting.type === side ? value : -value;
    }
    if (delta !== 0) cents.set(keyOf(name), (cents.get(keyOf(name)) ?? 0) + delta);
  }
  return new Map([...cents].map(([name, value]) => [name, value / 100]));
}

export function balanceFor(balances: Map<string, number>, vendorName: string): number {
  return balances.get(keyOf(vendorName)) ?? 0;
}

export type PayableEntry = { id: string; date: string; type: string; ref: string; effect: number };

/** The Accounts Payable entries behind one vendor's balance, oldest first: + for a bill, - for a payment. */
export function payableEntries(
  transactions: (PayableTxn & { id: string; transactionDate: string; type: string; referenceNumber?: string })[],
  isPayableAccount: (accountId: string) => boolean,
  vendorName: string,
  side: BalanceSide = "CREDIT"
): PayableEntry[] {
  const entries: PayableEntry[] = [];
  for (const txn of transactions) {
    if (txn.status !== "POSTED" || !txn.payee || keyOf(txn.payee) !== keyOf(vendorName)) continue;
    let delta = 0;
    for (const posting of txn.postings) {
      if (!isPayableAccount(posting.accountId)) continue;
      const value = Math.round(posting.amount * 100);
      delta += posting.type === side ? value : -value;
    }
    if (delta !== 0) entries.push({ id: txn.id, date: txn.transactionDate, type: txn.type, ref: txn.referenceNumber ?? "", effect: delta / 100 });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}
