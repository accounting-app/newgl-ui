import { describe, expect, test } from "bun:test";

import type { Invoice } from "@/lib/services/invoices-service";
import type { Transaction } from "@/modules/accounting/domain/models";
import { salesFunnel } from "./funnel";

const txn = (type: string, date: string, amount: number, status = "POSTED") => ({ id: `${type}${date}${amount}`, type, status, transactionDate: date, postings: [{ type: "DEBIT", amount }, { type: "CREDIT", amount }] }) as unknown as Transaction;
const invoice = (date: string, open: number, status = "OPEN") => ({ invoiceDate: date, openBalance: open, status }) as unknown as Invoice;

describe("salesFunnel", () => {
  test("adds sales receipts and payments as Paid, deposits as Deposited, and open invoices as Not Paid", () => {
    const funnel = salesFunnel(
      [invoice("2026-12-01", 80), invoice("2026-12-02", 0, "PAID"), invoice("2026-10-01", 500)],
      [txn("SALES_RECEIPT", "2026-11-27", 200), txn("RECEIVE_PAYMENT", "2026-11-27", 90), txn("RECEIVE_PAYMENT", "2026-11-27", 877), txn("DEPOSIT", "2026-12-05", 10), txn("RECEIVE_PAYMENT", "2026-11-27", 5, "VOIDED"), txn("SALES_RECEIPT", "2026-09-01", 99), txn("EXPENSE", "2026-12-01", 7)],
      { from: "2026-11-16", to: "2026-12-16" }
    );
    expect(funnel).toEqual({ notPaid: { total: 80, count: 1 }, paid: { total: 1167, count: 3 }, deposited: { total: 10, count: 1 } });
  });
});
