import { describe, expect, test } from "bun:test";

import type { Invoice } from "@/lib/services/invoices-service";
import type { Transaction } from "@/modules/accounting/domain/models";
import { dateRangeFor, filterSales, salesRows, salesSummary } from "./sales-transactions";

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

describe("sales filters", () => {
  const rows = salesRows(
    [invoice({ id: "i1", invoiceDate: "2026-12-01", dueDate: "2026-12-31" }), invoice({ id: "i2", invoiceDate: "2026-11-01", dueDate: "2026-11-10", amount: 60, openBalance: 60 })],
    [txn("s1", "SALES_RECEIPT", "2026-11-27", 200), txn("p1", "RECEIVE_PAYMENT", "2026-11-27", 90), txn("d1", "DEPOSIT", "2026-12-05", 10)],
    new Map([["c1", "Acme"]]),
    "2026-12-16"
  );
  const base = { type: "all", status: "all", range: null, customer: "", delivery: "", errors: false } as const;

  test("date codes become ranges", () => {
    expect(dateRangeFor("d-30", "2026-12-16")).toEqual({ from: "2026-11-17", to: "2026-12-16" });
    expect(dateRangeFor("last-month", "2026-12-16")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(dateRangeFor("all", "2026-12-16")).toBeNull();
  });
  test("paid shows receipts and payments, open shows unpaid invoices", () => {
    expect(filterSales(rows, { ...base, status: "paid" }).map((r) => r.kind).sort()).toEqual(["RECEIVE_PAYMENT", "SALES_RECEIPT"]);
    expect(filterSales(rows, { ...base, status: "open" }).map((r) => r.id).sort()).toEqual(["i1", "i2"]);
    expect(filterSales(rows, { ...base, status: "overdue" }).map((r) => r.id)).toEqual(["i2"]);
  });
  test("the summary counts overdue, open and recently paid", () => {
    const summary = salesSummary(rows, "2026-12-16");
    expect(summary.overdue).toEqual({ count: 1, total: 60 });
    expect(summary.open).toEqual({ count: 2, total: 160 });
    expect(summary.paid).toEqual({ count: 2, total: 290 });
  });
});

