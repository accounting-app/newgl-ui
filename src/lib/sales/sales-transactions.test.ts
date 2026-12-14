import { describe, expect, test } from "bun:test";

import type { Invoice } from "@/lib/services/invoices-service";
import type { Transaction } from "@/modules/accounting/domain/models";
import { salesRows } from "./sales-transactions";

const invoice = (over: Partial<Invoice>) => ({ id: "i1", customerId: "c1", invoiceNumber: "1001", invoiceDate: "2026-12-01", dueDate: "2026-12-31", amount: 100, openBalance: 100, status: "OPEN", payments: [], ...over }) as unknown as Invoice;
const txn = (id: string, type: string, date: string, amount: number, status = "POSTED") =>
  ({ id, type, status, transactionDate: date, payee: "Acme", referenceNumber: id, postings: [{ type: "DEBIT", amount }, { type: "CREDIT", amount }] }) as unknown as Transaction;

describe("salesRows", () => {
  test("lists invoices with sales receipts, payments, credits and refunds, newest first", () => {
    const rows = salesRows(
      [invoice({ payments: [{ transactionId: "p1" }] as Invoice["payments"] })],
      [txn("p1", "RECEIVE_PAYMENT", "2026-12-02", 40), txn("s1", "SALES_RECEIPT", "2026-12-03", 25), txn("r1", "REFUND", "2026-12-04", 27), txn("e1", "EXPENSE", "2026-12-05", 9), txn("v1", "CREDIT_MEMO", "2026-11-30", 15, "VOIDED")],
      new Map([["c1", "Acme"]]),
      "2026-12-14"
    );
    expect(rows.map((r) => [r.kind, r.amount, r.status])).toEqual([
      ["REFUND", -27, "Paid"],
      ["SALES_RECEIPT", 25, "Paid"],
      ["RECEIVE_PAYMENT", 40, "Closed"],
      ["INVOICE", 100, "Unpaid"],
      ["CREDIT_MEMO", -15, "Voided"]
    ]);
  });

  test("calls an unpaid invoice past its due date overdue", () => {
    expect(salesRows([invoice({ dueDate: "2026-12-10" })], [], new Map(), "2026-12-14")[0]).toMatchObject({ status: "Overdue", customer: "Unknown customer" });
  });
});
