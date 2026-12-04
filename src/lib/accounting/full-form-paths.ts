import type { Transaction } from "@/modules/accounting/domain/models";

// The transaction types that have a full-screen form, and where it lives.
export const FULL_FORM_PATHS: Partial<Record<Transaction["type"], string>> = {
  EXPENSE: "/expense",
  CHECK: "/check",
  DEPOSIT: "/deposit",
  SALES_RECEIPT: "/salesreceipt",
  RECEIVE_PAYMENT: "/recvpayment",
  BILL_PAYMENT: "/billpayment",
  JOURNAL_ENTRY: "/journal"
};

// Types whose form can open as a copy (?copyFrom=<id>): same lines, today's date, no number, saved as a new transaction.
// Received and bill payments are left out because they are tied to the invoices or bills they settle.
const COPYABLE: ReadonlySet<Transaction["type"]> = new Set(["EXPENSE", "CHECK", "DEPOSIT", "SALES_RECEIPT", "JOURNAL_ENTRY"]);

/** Where "Copy" / "Duplicate" on a transaction row goes, or null when that type can't be copied. */
export function copyFormHref(type: Transaction["type"], id: string): string | null {
  const path = FULL_FORM_PATHS[type];
  return path && COPYABLE.has(type) ? `${path}?copyFrom=${encodeURIComponent(id)}` : null;
}
