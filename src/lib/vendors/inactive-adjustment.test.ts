import { describe, expect, test } from "bun:test";
import type { Account } from "@/modules/accounting/domain/models";
import { inactiveAdjustment } from "./inactive-adjustment";

const accounts = [
  { id: "ap", name: "Accounts Payable", category: "ACCOUNTS_PAYABLE", status: "ACTIVE" },
  { id: "re", name: "Retained Earnings", category: "EQUITY", status: "ACTIVE" }
] as unknown as Account[];

describe("inactiveAdjustment", () => {
  test("a balance we owe debits payables", () => {
    expect(inactiveAdjustment(accounts, 40)).toEqual({ postings: [{ accountId: "ap", type: "DEBIT", amount: 40 }, { accountId: "re", type: "CREDIT", amount: 40 }] });
  });
  test("a credit balance does the reverse", () => {
    expect(inactiveAdjustment(accounts, -12.5)).toEqual({ postings: [{ accountId: "ap", type: "CREDIT", amount: 12.5 }, { accountId: "re", type: "DEBIT", amount: 12.5 }] });
  });
  test("says what is missing", () => {
    expect(inactiveAdjustment([], 5)).toEqual({ problem: "There is no Accounts Payable account to adjust." });
    expect(inactiveAdjustment(accounts.slice(0, 1), 5)).toEqual({ problem: "There is no Retained Earnings account to use as the other side." });
    expect(inactiveAdjustment(accounts, 0)).toEqual({ problem: "There is no balance to adjust." });
  });
});
