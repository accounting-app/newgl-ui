import { describe, expect, test } from "bun:test";
import type { Account } from "@/modules/accounting/domain/models";
import { orderedChartRows, planAccountMove } from "./chart-move";

const acct = (id: string, name: string, extra: Partial<Account> = {}): Account => ({
  id, code: id, name, category: "EXPENSE", currency: "USD", currentBalance: 0, allowManualEntries: true, status: "ACTIVE", createdAt: "2026-01-01T00:00:00.000Z", ...extra
});

const chart = () => [acct("a", "Alpha", { sortOrder: 0 }), acct("b", "Beta", { sortOrder: 1 }), acct("c", "Gamma", { sortOrder: 2 }), acct("a1", "Alpha:One", { sortOrder: 0 }), acct("a2", "Alpha:Two", { sortOrder: 1 }), acct("b1", "Beta:Uno", { sortOrder: 0 })];

describe("orderedChartRows", () => {
  test("lists each parent followed by its sub-accounts, by position", () => {
    expect(orderedChartRows(chart()).map((r) => `${"-".repeat(r.depth)}${r.account.name}`)).toEqual(["Alpha", "-Alpha:One", "-Alpha:Two", "Beta", "-Beta:Uno", "Gamma"]);
  });
  test("accounts without a position sort by name after positioned ones", () => {
    const rows = orderedChartRows([acct("x", "Zed"), acct("y", "Yak", { sortOrder: 0 }), acct("w", "Wasp")]);
    expect(rows.map((r) => r.account.name)).toEqual(["Yak", "Wasp", "Zed"]);
  });
});

describe("planAccountMove", () => {
  test("a parent moves before or after another parent", () => {
    const plan = planAccountMove(chart(), "c", "a", "before");
    expect(plan.moves).toEqual([{ id: "c", sortOrder: 0 }, { id: "a", sortOrder: 1 }, { id: "b", sortOrder: 2 }]);
    expect(planAccountMove(chart(), "a", "c", "after").moves).toEqual([{ id: "b", sortOrder: 0 }, { id: "c", sortOrder: 1 }, { id: "a", sortOrder: 2 }]);
  });
  test("a parent can't be dropped onto a sub-account", () => {
    expect(planAccountMove(chart(), "c", "a1", "before").error).toContain("can't be moved under another account");
  });
  test("a sub-account reorders inside its own parent without renaming", () => {
    expect(planAccountMove(chart(), "a2", "a1", "before").moves).toEqual([{ id: "a2", sortOrder: 0 }, { id: "a1", sortOrder: 1 }]);
  });
  test("a sub-account dropped on another parent moves inside it, renamed, as its last child", () => {
    expect(planAccountMove(chart(), "a1", "c", "before").moves).toEqual([{ id: "a1", sortOrder: 0, name: "Gamma:One" }]);
    expect(planAccountMove(chart(), "a1", "b", "after").moves).toEqual([{ id: "b1", sortOrder: 0 }, { id: "a1", sortOrder: 1, name: "Beta:One" }]);
  });
  test("a sub-account dropped next to a sub-account of another parent joins that parent at that spot", () => {
    expect(planAccountMove(chart(), "a1", "b1", "before").moves).toEqual([{ id: "a1", sortOrder: 0, name: "Beta:One" }, { id: "b1", sortOrder: 1 }]);
  });
  test("moving a sub-account renames what is below it too", () => {
    const accounts = [...chart(), acct("a1x", "Alpha:One:Deep", { sortOrder: 0 })];
    const plan = planAccountMove(accounts, "a1", "c", "before");
    expect(plan.moves).toEqual([{ id: "a1", sortOrder: 0, name: "Gamma:One" }, { id: "a1x", sortOrder: 0, name: "Gamma:One:Deep" }]);
  });
  test("refuses a different account type, a clashing name, a locked account and a move under itself", () => {
    expect(planAccountMove([...chart(), acct("inc", "Income thing", { category: "INCOME" })], "a1", "inc", "before").error).toBe("Subaccounts must have the same type as their parents.");
    expect(planAccountMove([...chart(), acct("g1", "Gamma:One")], "a1", "c", "before").error).toContain('already an account named "Gamma:One"');
    expect(planAccountMove(chart().map((a) => (a.id === "a1" ? { ...a, locked: true } : a)), "a1", "c", "before").error).toContain("locked");
    expect(planAccountMove([...chart(), acct("a1x", "Alpha:One:Deep")], "a1", "a1x", "before").error).toContain("under itself");
  });
  test("a locked sub-account can still change position inside its parent", () => {
    expect(planAccountMove(chart().map((a) => (a.id === "a2" ? { ...a, locked: true } : a)), "a2", "a1", "before").moves).toHaveLength(2);
  });
});
