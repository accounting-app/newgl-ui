import { describe, expect, test } from "bun:test";

import type { Transaction } from "@/modules/accounting/domain/models";
import { filterSearchRows, isoFromQboDate, qboDateFromIso, searchRows, searchTypeFromParam } from "./transaction-search";

const txn = (id: string, type: string, date: string, amount: number, payee = "Airtek") => ({ id, type, status: "POSTED", transactionDate: date, payee, postings: [{ type: "DEBIT", amount }, { type: "CREDIT", amount }] }) as unknown as Transaction;

describe("transaction search", () => {
  test("reads QuickBooks' address values", () => {
    expect(searchTypeFromParam("27")).toBe("DEPOSIT");
    expect(searchTypeFromParam("check")).toBe("CHECK");
    expect(searchTypeFromParam("99")).toBe("");
    expect(isoFromQboDate("11-16-2026")).toBe("2026-11-16");
    expect(qboDateFromIso("2026-12-16")).toBe("12-16-2026");
  });
  test("filters by dates, type and amount", () => {
    const rows = searchRows([txn("a", "DEPOSIT", "2026-11-27", 10), txn("b", "EXPENSE", "2026-11-27", 50), txn("c", "DEPOSIT", "2026-09-01", 500)]);
    const range = { from: "2026-11-16", to: "2026-12-16", ref: "", contact: "", amount: { op: "" as const, value: 0 } };
    expect(filterSearchRows(rows, { ...range, type: "DEPOSIT" }).map((r) => r.id)).toEqual(["a"]);
    expect(filterSearchRows(rows, { ...range, type: "", amount: { op: "gt", value: 20 } }).map((r) => r.id)).toEqual(["b"]);
  });
});
