import type { Transaction } from "@/modules/accounting/domain/models";

/** QuickBooks' numeric TRANSACTION_TYPE values in the address (27 is Deposit); the type names work too. */
const TYPE_BY_NUMBER: Record<string, Transaction["type"]> = { "27": "DEPOSIT" };

export const SEARCH_TYPE_LABEL: Record<Transaction["type"], string> = {
  CHECK: "Check",
  DEPOSIT: "Deposit",
  SALES_RECEIPT: "Sales receipt",
  RECEIVE_PAYMENT: "Payment",
  BILL_PAYMENT: "Bill payment",
  REFUND: "Refund",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  JOURNAL_ENTRY: "Journal entry",
  CREDIT_MEMO: "Credit memo",
  VENDOR_CREDIT: "Vendor credit",
  CREDIT_CARD_CREDIT: "Credit card credit"
};

export function searchTypeFromParam(value: string | null): Transaction["type"] | "" {
  if (!value) return "";
  if (TYPE_BY_NUMBER[value]) return TYPE_BY_NUMBER[value];
  const name = value.toUpperCase();
  return name in SEARCH_TYPE_LABEL ? (name as Transaction["type"]) : "";
}

/** "11-16-2026" in the address to "2026-11-16"; anything else is no date. */
export function isoFromQboDate(value: string | null): string {
  const match = value ? /^(\d{2})-(\d{2})-(\d{4})$/.exec(value) : null;
  return match ? `${match[3]}-${match[1]}-${match[2]}` : "";
}
export function qboDateFromIso(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[2]}-${match[3]}-${match[1]}` : "";
}

export type SearchRow = { id: string; date: string; type: Transaction["type"]; ref: string; contact: string; dueDate: string; amount: number; memo: string; modified: string; status: string; balance: number };
export type AmountFilter = { op: "" | "eq" | "gt" | "lt"; value: number };
export type SearchFilter = { from: string; to: string; type: Transaction["type"] | ""; ref: string; contact: string; amount: AmountFilter };

export function searchRows(transactions: Transaction[]): SearchRow[] {
  return transactions
    .filter((t) => t.status === "POSTED" || t.status === "VOIDED")
    .map((t) => ({
      id: t.id,
      date: t.transactionDate,
      type: t.type,
      ref: t.details?.number ?? t.referenceNumber ?? "",
      contact: t.payee ?? "",
      dueDate: t.dueDate ?? "",
      amount: t.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + Math.round(p.amount * 100), 0) / 100,
      memo: t.memo ?? "",
      modified: t.updatedAt ?? t.postedAt ?? t.createdAt ?? "",
      status: t.status === "VOIDED" ? "Voided" : "",
      balance: 0
    }));
}

export function filterSearchRows(rows: SearchRow[], f: SearchFilter): SearchRow[] {
  const ref = f.ref.trim().toLowerCase();
  const contact = f.contact.trim().toLowerCase();
  return rows
    .filter(
      (r) =>
        (!f.from || r.date >= f.from) &&
        (!f.to || r.date <= f.to) &&
        (!f.type || r.type === f.type) &&
        (!ref || r.ref.toLowerCase().includes(ref)) &&
        (!contact || r.contact.toLowerCase().includes(contact)) &&
        (!f.amount.op || (f.amount.op === "eq" ? r.amount === f.amount.value : f.amount.op === "gt" ? r.amount > f.amount.value : r.amount < f.amount.value))
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}
