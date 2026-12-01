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
