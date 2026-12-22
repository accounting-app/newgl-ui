import { describe, expect, test } from "bun:test";
import { amountMatchIds, changedTransactionIds, findMatchingPairs, matchByReferences, matchStatement, parseStatementCsv, progressCounts, reReconcileValues, type RecEntry } from "./reconcile-tools";
import type { RegisterEntry } from "@/modules/accounting/domain/models";

const e = (id: string, date: string, over: Partial<RecEntry> = {}): RecEntry => ({ transactionId: id, date, ...over });

describe("reconcile tools", () => {
  const rows = [e("p1", "2026-12-01", { payment: 100 }), e("d1", "2026-12-03", { deposit: 100 }), e("p2", "2026-12-02", { payment: 50.5, refNumber: "1001" }), e("d2", "2026-12-20", { deposit: 50.5, refNumber: "DEP-2" })];

  test("search for amount", () => {
    expect(amountMatchIds(rows, "$100")).toEqual(["p1", "d1"]);
    expect(amountMatchIds(rows, "50.50")).toEqual(["p2", "d2"]);
    expect(amountMatchIds(rows, "abc")).toEqual([]);
  });
  test("progress counts", () => {
    expect(progressCounts(rows, new Set(["p1", "d2"]))).toEqual({ cleared: 2, uncleared: 2, total: 4 });
  });
  test("matching pairs respect the window", () => {
    expect(findMatchingPairs(rows, new Set(), 5, 5)).toEqual([["p1", "d1"]]);
    expect(findMatchingPairs(rows, new Set(), 5, 30).map((p) => p.join(">"))).toEqual(["p1>d1", "p2>d2"]);
    expect(findMatchingPairs(rows, new Set(["d1"]), 5, 30).map((p) => p.join(">"))).toEqual(["p2>d2"]);
    expect(findMatchingPairs(rows, new Set(), 0, 1)).toEqual([]);
  });
  test("match from reference numbers", () => {
    expect(matchByReferences(rows, "1001, dep-2 9999")).toEqual({ matched: ["p2", "d2"], missing: ["9999"] });
  });
  test("statement csv", () => {
    const lines = parseStatementCsv("Date,Description,Amount\n12/01/2026,Rent,-100.00\n2026-12-03,Customer,100\nbad,x,1");
    expect(lines).toEqual([{ date: "2026-12-01", amount: -100, description: "Rent" }, { date: "2026-12-03", amount: 100, description: "Customer" }]);
    const split = parseStatementCsv("Posted date,Memo,Debit,Credit\n12/02/2026,Fee,50.50,\n12/20/2026,Pay,,50.50");
    expect(split).toEqual([{ date: "2026-12-02", amount: -50.5, description: "Fee" }, { date: "2026-12-20", amount: 50.5, description: "Pay" }]);
    expect(typeof parseStatementCsv("Foo,Bar\n1,2")).toBe("string");
  });
  test("statement matching", () => {
    const lines = parseStatementCsv("Date,Description,Amount\n12/01/2026,Rent,-100\n12/03/2026,In,100\n12/09/2026,Mystery,-7") as ReturnType<typeof parseStatementCsv> & object;
    const result = matchStatement(lines as never, rows, new Set(), 3, false);
    expect(result.matched.map((m) => m.transactionId)).toEqual(["p1", "d1"]);
    expect(result.unmatchedLines.map((l) => l.description)).toEqual(["Mystery"]);
    expect(result.notOnStatement.map((x) => x.transactionId)).toEqual(["p2", "d2"]);
  });
  test("edited rows", () => {
    const base = { id: "x", accountId: "a", transactionType: "EXPENSE", runningBalance: 0, status: "POSTED", createdAt: "" } as unknown as RegisterEntry;
    const before = [{ ...base, transactionId: "t1", date: "2026-12-01", payment: 10 }, { ...base, transactionId: "t2", date: "2026-12-01", payment: 20 }];
    const after = [{ ...before[0] }, { ...before[1], payment: 25 }];
    expect(changedTransactionIds(before, after)).toEqual(["t2"]);
  });
  test("re-reconcile values", () => {
    const base = { beginningBalance: 1000, creditNormal: false, rows, today: "2026-12-20" };
    expect(reReconcileValues({ ...base, lastStatement: { date: "2026-11-30", balance: 900 }, matchesLast: false })).toEqual({ date: "2026-11-30", balance: 900, source: "last statement" });
    expect(reReconcileValues({ ...base, lastStatement: null, matchesLast: true })).toEqual({ date: "2026-12-20", balance: 1000 - 150.5 + 150.5, source: "current balance" });
  });
});
