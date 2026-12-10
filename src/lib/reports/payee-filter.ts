import type { LedgerPosting, Transaction } from "@/modules/accounting/domain/models";

type NamedDocument = { postedTransactionId?: string; payments: { transactionId: string }[] };

/**
 * Which customer or vendor each ledger transaction belongs to, by name: the payee written on the transaction,
 * and for invoices and bills also their entry and payment transactions (which carry no payee of their own).
 */
export function payeeByTransaction(
  transactions: Pick<Transaction, "id" | "payee">[],
  invoices: (NamedDocument & { customerId: string })[],
  bills: (NamedDocument & { vendorId: string })[],
  customerNames: Map<string, string>,
  vendorNames: Map<string, string>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const txn of transactions) if (txn.payee?.trim()) map.set(txn.id, txn.payee.trim());
  const link = (doc: NamedDocument, name: string | undefined) => {
    if (!name) return;
    if (doc.postedTransactionId) map.set(doc.postedTransactionId, name);
    for (const payment of doc.payments) map.set(payment.transactionId, name);
  };
  for (const invoice of invoices) link(invoice, customerNames.get(invoice.customerId));
  for (const bill of bills) link(bill, vendorNames.get(bill.vendorId));
  return map;
}

/** Keeps only the postings of transactions that belong to `name` (case does not matter). */
export function filterPostingsByPayee(postings: LedgerPosting[], payees: Map<string, string>, name: string): LedgerPosting[] {
  const wanted = name.trim().toLowerCase();
  return postings.filter((posting) => payees.get(posting.transactionId)?.toLowerCase() === wanted);
}
