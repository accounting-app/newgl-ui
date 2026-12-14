import { describe, expect, test } from "bun:test";

import { cleanupSuggestions } from "./cleanup-suggestions";
import type { Account } from "@/modules/accounting/domain/models";

const account = (id: string, name: string, extra: Partial<Account> = {}) => ({ id, name, category: "EXPENSE", status: "ACTIVE", currentBalance: 0, ...extra }) as Account;

describe("cleanupSuggestions", () => {
  test("offers unused accounts and repeated names only", () => {
    const accounts = [
      account("used", "Rent"),
      account("unused", "Travel"),
      account("parent", "Utilities"),
      account("child", "Utilities:Travel", { currentBalance: 5 }),
      account("ap", "Accounts Payable", { category: "ACCOUNTS_PAYABLE" }),
      account("locked", "Meals", { locked: true }),
      account("old", "Old", { status: "ARCHIVED" })
    ];
    const found = cleanupSuggestions(accounts, [{ postings: [{ accountId: "used", type: "DEBIT", amount: 1 }] }]);
    expect(found.map((s) => [s.kind, s.accounts.map((a) => a.id)])).toEqual([
      ["duplicate", ["unused", "child"]],
      ["unused", ["unused"]]
    ]);
  });
});
