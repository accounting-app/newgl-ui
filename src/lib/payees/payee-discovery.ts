import type { PayeeKind } from "@/lib/payees/payee-records";
import type { Transaction } from "@/modules/accounting/domain/models";

// Finds payee names that appear on transactions but are not in Customers, Vendors
// or Employees yet (for example names typed on a register before payees were saved
// to their lists), and guesses which list each belongs in.

export type PayeeCandidate = {
  name: string;
  suggestedKind: PayeeKind;
  uses: number;
  lastDate: string;
};

// Money going out is usually a vendor; money coming in, a customer. The user can change every guess.
const VENDOR_TYPES = new Set<Transaction["type"]>(["EXPENSE", "CHECK", "BILL_PAYMENT"]);
const CUSTOMER_TYPES = new Set<Transaction["type"]>(["DEPOSIT", "SALES_RECEIPT", "RECEIVE_PAYMENT", "REFUND"]);

const norm = (name: string) => name.trim().toLowerCase();

export function findUnlistedPayees(transactions: Pick<Transaction, "payee" | "type" | "status" | "transactionDate">[], knownNames: string[]): PayeeCandidate[] {
  const known = new Set(knownNames.map(norm));
  const found = new Map<string, { name: string; vendorVotes: number; customerVotes: number; uses: number; lastDate: string }>();
  for (const txn of transactions) {
    const name = txn.payee?.trim();
    if (!name || txn.status === "VOIDED" || known.has(norm(name))) continue;
    // Journal entries and transfers carry labels like "Sample Transfer", not people or companies.
    if (txn.type === "JOURNAL_ENTRY" || txn.type === "TRANSFER") continue;
    const key = norm(name);
    const entry = found.get(key) ?? { name, vendorVotes: 0, customerVotes: 0, uses: 0, lastDate: "" };
    entry.uses += 1;
    if (VENDOR_TYPES.has(txn.type)) entry.vendorVotes += 1;
    if (CUSTOMER_TYPES.has(txn.type)) entry.customerVotes += 1;
    if (txn.transactionDate > entry.lastDate) entry.lastDate = txn.transactionDate;
    found.set(key, entry);
  }
  return [...found.values()]
    .map((e) => ({ name: e.name, suggestedKind: (e.customerVotes > e.vendorVotes ? "CUSTOMER" : "VENDOR") as PayeeKind, uses: e.uses, lastDate: e.lastDate }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
