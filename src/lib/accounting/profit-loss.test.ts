import { describe, expect, test } from "bun:test";
import { buildPlModel, computeProfitAndLoss, isCogsAccount } from "@/lib/accounting/profit-loss";
import type { Account, LedgerPosting } from "@/modules/accounting/domain/models";

const account = (name: string, category: Account["category"], subtype?: string) =>
  ({ id: name, name, category, subtype, status: "ACTIVE", currentBalance: 0 }) as Account;
const posting = (accountId: string, entryType: "DEBIT" | "CREDIT", amount: number, postingDate = "2026-03-01") =>
  ({ id: `${accountId}-${amount}-${entryType}`, transactionId: "t", accountId, entryType, amount, postingDate, status: "POSTED" }) as LedgerPosting;

const accounts = [
  account("Sales", "INCOME"),
  account("Cost of Goods Sold", "EXPENSE", "Supplies & Materials - COGS"),
  account("Office", "EXPENSE", "Office/General Administrative Expenses"),
  account("Interest", "OTHER_INCOME"),
  account("Discrepancies", "OTHER_EXPENSE"),
  account("Unused", "EXPENSE")
];
const byId = new Map(accounts.map((a) => [a.id, a]));
const postings = [
  posting("Sales", "CREDIT", 1000),
  posting("Cost of Goods Sold", "DEBIT", 100),
  posting("Office", "DEBIT", 60),
  posting("Interest", "CREDIT", 5),
  posting("Discrepancies", "DEBIT", 700),
  posting("Sales", "CREDIT", 50, "2025-01-01")
];

describe("computeProfitAndLoss", () => {
  const data = computeProfitAndLoss(postings, byId, "2026-01-01", "2026-12-31");

  test("splits cost of goods sold and other income/expenses, and chains the totals like QuickBooks", () => {
    expect(data.totals).toEqual({ income: 1000, cogs: 100, grossProfit: 900, expenses: 60, netOperating: 840, otherIncome: 5, otherExpenses: 700, netOther: -695, netIncome: 145 });
    expect(data.rows.cogs.map((r) => r.name)).toEqual(["Cost of Goods Sold"]);
    expect(data.rows.expenses.map((r) => r.name)).toEqual(["Office"]);
  });

  test("only counts postings inside the period", () => {
    expect(computeProfitAndLoss(postings, byId, "", "").totals.income).toBe(1050);
  });

  test("row modes: active hides untouched accounts, all lists them, nonzero hides zero rows", () => {
    expect(data.rows.expenses.map((r) => r.name)).not.toContain("Unused");
    const all = computeProfitAndLoss(postings, byId, "2026-01-01", "2026-12-31", "all");
    expect(all.rows.expenses.map((r) => r.name)).toEqual(["Office", "Unused"]);
    const netZero = computeProfitAndLoss([posting("Office", "DEBIT", 5), posting("Office", "CREDIT", 5)], byId, "", "");
    expect(netZero.rows.expenses).toHaveLength(1);
    expect(computeProfitAndLoss([posting("Office", "DEBIT", 5), posting("Office", "CREDIT", 5)], byId, "", "", "nonzero").rows.expenses).toHaveLength(0);
  });
});

describe("isCogsAccount", () => {
  test("recognizes the cost of sales detail types, and only on expenses", () => {
    expect(isCogsAccount({ category: "EXPENSE", subtype: "Cost of labor - COS" })).toBe(true);
    expect(isCogsAccount({ category: "EXPENSE", subtype: "Auto" })).toBe(false);
    expect(isCogsAccount({ category: "INCOME", subtype: "Supplies & Materials - COGS" })).toBe(false);
  });
});

describe("buildPlModel", () => {
  const a = computeProfitAndLoss(postings, byId, "2026-01-01", "2026-12-31");
  const b = computeProfitAndLoss([posting("Sales", "CREDIT", 400)], byId, "2026-01-01", "2026-12-31");

  test("adds a Total column over the periods", () => {
    const model = buildPlModel([a, b], (values) => [...values, values.reduce((s, v) => s + v, 0)]);
    expect(model.totals.income).toEqual([1000, 400, 1400]);
    expect(model.rows.income[0].values).toEqual([1000, 400, 1400]);
  });
});
