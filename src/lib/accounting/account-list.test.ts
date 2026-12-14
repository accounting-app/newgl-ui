import { describe, expect, test } from "bun:test";
import { accountListRows, viewAccountList } from "@/lib/accounting/account-list";
import type { Account } from "@/modules/accounting/domain/models";

const account = (name: string, category: Account["category"], extra: Partial<Account> = {}) =>
  ({ id: name, name, category, status: "ACTIVE", currentBalance: 10, ...extra }) as Account;

describe("accountListRows", () => {
  test("orders by type, keeps sub-accounts under their parent and hides archived accounts", () => {
    const rows = accountListRows([
      account("Rent", "EXPENSE"),
      account("Bank:Savings", "BANK"),
      account("Old", "BANK", { status: "ARCHIVED" }),
      account("Loan", "CREDIT_CARD"),
      account("Bank", "BANK")
    ]);
    expect(rows.map((row) => row.account.name)).toEqual(["Bank", "Bank:Savings", "Loan", "Rent"]);
  });

  test("shows a balance for balance sheet accounts only", () => {
    const rows = accountListRows([account("Bank", "BANK"), account("Sales", "INCOME")]);
    expect(rows.map((row) => row.balance)).toEqual([10, null]);
  });
});

describe("viewAccountList", () => {
  const rows = [
    { account: { name: "Zeta", category: "BANK" }, balance: 5 },
    { account: { name: "Alpha", category: "INCOME" }, balance: null },
    { account: { name: "Mid", category: "BANK" }, balance: 50 }
  ];
  test("filters by type and sorts, without changing the input", () => {
    expect(viewAccountList(rows, { category: "BANK", sort: "name" }).map((r) => r.account.name)).toEqual(["Mid", "Zeta"]);
    expect(viewAccountList(rows, { category: "", sort: "balance" }).map((r) => r.account.name)).toEqual(["Mid", "Zeta", "Alpha"]);
    expect(rows[0].account.name).toBe("Zeta");
  });
});
