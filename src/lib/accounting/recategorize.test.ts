import { expect, test } from "bun:test";
import { recategorizeBody, singleCategoryLine } from "./recategorize";
import type { Transaction } from "@/modules/accounting/domain/models";

const accounts = new Map([["bank", { category: "BANK" as const }], ["rent", { category: "EXPENSE" as const }], ["gas", { category: "EXPENSE" as const }], ["sales", { category: "INCOME" as const }]]);
const expense = { type: "EXPENSE", status: "POSTED", transactionDate: "2026-12-01", payee: "Acme", memo: "m", sourceAccountId: "bank", postings: [{ accountId: "rent", type: "DEBIT", amount: 10, description: "d" }, { accountId: "bank", type: "CREDIT", amount: 10 }] } as Transaction;

test("a one-line expense can be recategorized and keeps everything else", () => {
  const body = recategorizeBody(expense, accounts, "gas")!;
  expect(body.postings.map((p) => p.accountId)).toEqual(["gas", "bank"]);
  expect(body.payee).toBe("Acme");
  expect(body.postings[0].description).toBe("d");
});
test("splits, other types, voided ones and non-expense targets are refused", () => {
  expect(singleCategoryLine({ ...expense, postings: [...expense.postings, { accountId: "gas", type: "DEBIT", amount: 1 }] }, accounts)).toBeNull();
  expect(singleCategoryLine({ ...expense, type: "DEPOSIT" }, accounts)).toBeNull();
  expect(singleCategoryLine({ ...expense, status: "VOIDED" }, accounts)).toBeNull();
  expect(recategorizeBody(expense, accounts, "sales")).toBeNull();
});
