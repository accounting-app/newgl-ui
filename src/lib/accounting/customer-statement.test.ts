import { describe, expect, test } from "bun:test";
import { buildStatement, nextStatementNumber, owedOn, type StatementInvoice } from "./customer-statement";

const invoices: StatementInvoice[] = [
  { invoiceNumber: "1", invoiceDate: "2026-10-05", dueDate: "2026-11-04", amount: 100, payments: [{ date: "2026-11-10", amount: 40 }] },
  { invoiceNumber: "2", invoiceDate: "2026-11-20", dueDate: "2026-12-20", amount: 50, payments: [] }
];

describe("buildStatement", () => {
  test("balance forward carries what was owed before the period", () => {
    const s = buildStatement(invoices, "BALANCE_FORWARD", "2026-11-01", "2026-11-30");
    expect(s.beginningBalance).toBe(100);
    expect(s.lines.map((l) => [l.description, l.balance])).toEqual([["Payment (Invoice # 1)", 60], ["Invoice # 2", 110]]);
    expect(s.endingBalance).toBe(110);
  });
  test("transaction statement starts at zero", () => {
    const s = buildStatement(invoices, "TRANSACTION", "2026-11-01", "2026-11-30");
    expect(s.beginningBalance).toBe(0);
    expect(s.endingBalance).toBe(10);
  });
  test("open item lists only what is still owed at the end date", () => {
    const s = buildStatement(invoices, "OPEN_ITEM", "2026-11-01", "2026-11-30");
    expect(s.lines.map((l) => l.charge)).toEqual([60, 50]);
    expect(s.endingBalance).toBe(110);
    expect(buildStatement(invoices, "OPEN_ITEM", "2026-11-01", "2026-11-05").endingBalance).toBe(100);
  });
});

test("owedOn ignores later payments and invoices not issued yet", () => {
  expect(owedOn(invoices[0], "2026-11-09")).toBe(100);
  expect(owedOn(invoices[1], "2026-11-01")).toBe(0);
});

test("nextStatementNumber", () => {
  expect(nextStatementNumber([])).toBe("1");
  expect(nextStatementNumber(["1", "7", "3"])).toBe("8");
});
