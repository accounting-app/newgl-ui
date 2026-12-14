import { describe, expect, test } from "bun:test";
import type { Transaction } from "@/modules/accounting/domain/models";
import { findCombinedMatches, findMatches } from "./bank-match";

const txn = (id: string, date: string, bankType: "DEBIT" | "CREDIT", amount: number, extra: Partial<Transaction> = {}) =>
  ({ id, status: "POSTED", transactionDate: date, postings: [{ accountId: "bank", type: bankType, amount }, { accountId: "other", type: bankType === "DEBIT" ? "CREDIT" : "DEBIT", amount }], ...extra }) as unknown as Transaction;

describe("findMatches", () => {
  const all = [txn("a", "2026-03-10", "CREDIT", 50), txn("b", "2026-03-12", "CREDIT", 50), txn("c", "2026-03-11", "DEBIT", 50), txn("d", "2026-05-01", "CREDIT", 50), txn("e", "2026-03-11", "CREDIT", 51)];
  test("same amount and direction near the date, nearest first", () => {
    expect(findMatches({ date: "2026-03-12", spent: 50 }, all, "bank", new Set()).map((t) => t.id)).toEqual(["b", "a"]);
  });
  test("money in matches debits", () => {
    expect(findMatches({ date: "2026-03-12", received: 50 }, all, "bank", new Set()).map((t) => t.id)).toEqual(["c"]);
  });
  test("skips taken, voided and unposted", () => {
    const list = [...all, txn("f", "2026-03-12", "CREDIT", 50, { reversedAt: "x" } as Partial<Transaction>), txn("g", "2026-03-12", "CREDIT", 50, { status: "DRAFT" })];
    expect(findMatches({ date: "2026-03-12", spent: 50 }, list, "bank", new Set(["b"])).map((t) => t.id)).toEqual(["a"]);
  });
});

describe("findCombinedMatches", () => {
  const all = [txn("a", "2026-03-10", "DEBIT", 30), txn("b", "2026-03-11", "DEBIT", 20), txn("c", "2026-03-12", "DEBIT", 15), txn("d", "2026-03-12", "DEBIT", 5), txn("e", "2026-03-12", "CREDIT", 20)];
  test("finds two or three transactions that add up, never more", () => {
    const groups = findCombinedMatches({ date: "2026-03-12", received: 50 }, all, "bank", new Set()).map((g) => g.map((t) => t.id).sort().join("+")).sort();
    expect(groups).toEqual(["a+b", "a+c+d"]);
  });
  test("leaves out what is already matched", () => {
    expect(findCombinedMatches({ date: "2026-03-12", received: 50 }, all, "bank", new Set(["a"]))).toEqual([]);
  });
});
