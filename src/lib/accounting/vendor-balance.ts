// What you owe a vendor, worked out from the ledger the way QuickBooks does: every posted
// transaction filed under the vendor's name adds its credits to Accounts Payable (a bill) and
// subtracts its debits (a payment). A payment with no bill behind it leaves a negative balance.

type PayableTxn = {
  payee?: string;
  status: string;
  postings: { accountId: string; type: "DEBIT" | "CREDIT"; amount: number }[];
};

const keyOf = (name: string) => name.trim().toLowerCase();

/** Signed balance per payee name (lower-cased): positive = owed to the vendor, negative = paid too much. */
export function payableBalanceByPayee(transactions: PayableTxn[], isPayableAccount: (accountId: string) => boolean): Map<string, number> {
  const cents = new Map<string, number>();
  for (const txn of transactions) {
    const name = txn.payee?.trim();
    if (!name || txn.status !== "POSTED") continue;
    let delta = 0;
    for (const posting of txn.postings) {
      if (!isPayableAccount(posting.accountId)) continue;
      const value = Math.round(posting.amount * 100);
      delta += posting.type === "CREDIT" ? value : -value;
    }
    if (delta !== 0) cents.set(keyOf(name), (cents.get(keyOf(name)) ?? 0) + delta);
  }
  return new Map([...cents].map(([name, value]) => [name, value / 100]));
}

export function balanceFor(balances: Map<string, number>, vendorName: string): number {
  return balances.get(keyOf(vendorName)) ?? 0;
}
