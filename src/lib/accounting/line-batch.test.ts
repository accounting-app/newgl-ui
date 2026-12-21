import { expect, test } from "bun:test";
import { planLineBatch } from "./line-batch";
import type { Transaction } from "@/modules/accounting/domain/models";

const t = (over: Partial<Transaction> = {}) => ({ id: "t1", type: "EXPENSE", status: "POSTED", transactionDate: "2026-03-01", payee: "Acme", postings: [{ accountId: "exp", type: "DEBIT", amount: 10 }, { accountId: "bank", type: "CREDIT", amount: 10 }], ...over }) as Transaction;

test("moves one account's lines and sets a class, keeping amounts", () => {
  const r = planLineBatch([t()], { accountId: "exp" }, { accountId: "exp2", className: "East" });
  expect(r).toHaveLength(1);
  expect(r[0]!.after[0]).toEqual({ accountId: "exp2", type: "DEBIT", amount: 10, details: { class: "East" } });
  expect(r[0]!.after[1]).toEqual(t().postings[1]);
});
test("filters by date, payee and skips voided or unchanged", () => {
  const list = [t(), t({ id: "t2", transactionDate: "2025-01-01" }), t({ id: "t3", status: "VOIDED" }), t({ id: "t4", payee: "Other" })];
  expect(planLineBatch(list, { from: "2026-01-01", payee: "acme" }, { className: "X" }).map((x) => x.transactionId)).toEqual(["t1"]);
  expect(planLineBatch([t()], { accountId: "exp" }, { accountId: "exp" })).toEqual([]);
  expect(planLineBatch([t()], {}, {})).toEqual([]);
});
