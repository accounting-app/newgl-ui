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
