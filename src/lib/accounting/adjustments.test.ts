import { expect, test } from "bun:test";
import { planBalanceAdjustment, planReallocation } from "./adjustments";

test("reallocation splits by percent and balances", () => {
  const r = planReallocation({ sourceAccountId: "rent", sourceSide: "DEBIT", amount: 100.01, targets: [{ accountId: "a", percent: 50 }, { accountId: "b", percent: 50, className: "East" }] });
  if ("error" in r) throw new Error(r.error);
  expect(r.postings[0]).toMatchObject({ accountId: "rent", type: "CREDIT", amount: 100.01 });
  expect(r.postings.slice(1).map((p) => [p.accountId, p.type, p.amount])).toEqual([["a", "DEBIT", 50.01], ["b", "DEBIT", 50]]);
  expect(r.postings[2].details).toEqual({ class: "East" });
});
test("reallocation checks its input", () => {
  expect("error" in planReallocation({ sourceAccountId: "x", sourceSide: "DEBIT", amount: 10, targets: [{ accountId: "a", percent: 60 }] })).toBe(true);
  expect("error" in planReallocation({ sourceAccountId: "x", sourceSide: "DEBIT", amount: 0, targets: [{ accountId: "a", percent: 100 }] })).toBe(true);
  expect("error" in planReallocation({ sourceAccountId: "x", sourceSide: "DEBIT", amount: 10, targets: [{ accountId: "x", percent: 100 }] })).toBe(true);
  const income = planReallocation({ sourceAccountId: "s", sourceSide: "CREDIT", amount: 10, targets: [{ accountId: "t", percent: 100 }] });
  if ("error" in income) throw new Error(income.error);
  expect(income.postings.map((p) => p.type)).toEqual(["DEBIT", "CREDIT"]);
});
test("balance adjustment offsets to retained earnings", () => {
  const r = planBalanceAdjustment([
    { accountId: "cash", creditNormal: false, current: 100, desired: 150 },
    { accountId: "loan", creditNormal: true, current: 500, desired: 450 },
    { accountId: "same", creditNormal: false, current: 5, desired: 5 }
  ], "re");
  if ("error" in r) throw new Error(r.error);
  expect(r.postings.map((p) => [p.accountId, p.type, p.amount])).toEqual([["cash", "DEBIT", 50], ["loan", "DEBIT", 50], ["re", "CREDIT", 100]]);
  const debits = r.postings.filter((p) => p.type === "DEBIT").reduce((s, p) => s + p.amount, 0);
  const credits = r.postings.filter((p) => p.type === "CREDIT").reduce((s, p) => s + p.amount, 0);
  expect(debits).toBe(credits);
  expect("error" in planBalanceAdjustment([{ accountId: "a", creditNormal: false, current: 1, desired: 1 }], "re")).toBe(true);
});

import { allocateCost } from "./adjustments";
test("cost allocation spreads in proportion and keeps the total", () => {
  const out = allocateCost([10000, 30000, 0], 1001);
  expect(out.reduce((s, v) => s + v, 0)).toBe(41001);
  expect(out[0]).toBe(10250);
  expect(out[2]).toBe(0);
  expect(allocateCost([0, 0], 500)).toEqual([0, 0]);
});

import { balanceAsOf } from "./adjustments";
test("balance on a date", () => {
  const txns = [
    { status: "POSTED", transactionDate: "2026-01-05", postings: [{ accountId: "cash", type: "DEBIT", amount: 100 }, { accountId: "eq", type: "CREDIT", amount: 100 }] },
    { status: "POSTED", transactionDate: "2026-03-05", postings: [{ accountId: "cash", type: "CREDIT", amount: 30 }, { accountId: "eq", type: "DEBIT", amount: 30 }] },
    { status: "POSTED", reversedAt: "x", transactionDate: "2026-02-01", postings: [{ accountId: "cash", type: "DEBIT", amount: 999 }] }
  ];
  expect(balanceAsOf("cash", false, "2026-02-01", txns)).toBe(100);
  expect(balanceAsOf("cash", false, "2026-12-31", txns)).toBe(70);
  expect(balanceAsOf("eq", true, "2026-12-31", txns)).toBe(70);
});

import { netDebitInRange } from "./adjustments";
test("net debit in a date range", () => {
  const txns = [
    { status: "POSTED", transactionDate: "2026-01-05", postings: [{ accountId: "rent", type: "DEBIT", amount: 100 }] },
    { status: "POSTED", transactionDate: "2026-02-05", postings: [{ accountId: "rent", type: "DEBIT", amount: 40 }, { accountId: "rent", type: "CREDIT", amount: 10 }] }
  ];
  expect(netDebitInRange("rent", "2026-02-01", "2026-02-28", txns)).toBe(30);
  expect(netDebitInRange("rent", "2026-01-01", "2026-12-31", txns)).toBe(130);
});

import { parseTrialBalance } from "./adjustments";
test("trial balance paste becomes a balanced entry", () => {
  const accts = [{ id: "cash", name: "Cash" }, { id: "loan", name: "Bank Loan" }, { id: "obe", name: "Opening Balance Equity" }];
  const r = parseTrialBalance("Account,Debit,Credit\nCash,1000,\nBank Loan,,400\nGhost,5,\n", accts, "obe");
  expect(r.unmatched).toEqual(["Ghost"]);
  expect(r.difference).toBe(600);
  expect(r.postings.map((p) => [p.accountId, p.type, p.amount])).toEqual([["cash", "DEBIT", 1000], ["loan", "CREDIT", 400], ["obe", "CREDIT", 600]]);
  expect(parseTrialBalance("Cash\t$1,000.00\t", accts, "obe").postings[0]).toMatchObject({ accountId: "cash", amount: 1000 });
});
