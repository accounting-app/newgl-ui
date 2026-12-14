import { describe, expect, test } from "bun:test";
import type { LedgerPosting } from "@/modules/accounting/domain/models";
import { salesTaxSummary } from "./sales-tax-report";

const posting = (transactionId: string, accountId: string, entryType: "DEBIT" | "CREDIT", amount: number, postingDate: string) =>
  ({ transactionId, accountId, entryType, amount, postingDate, status: "POSTED" }) as unknown as LedgerPosting;

const postings = [
  posting("old", "tax", "CREDIT", 5, "2026-10-01"),
  posting("sale", "ar", "DEBIT", 107, "2026-11-02"),
  posting("sale", "income", "CREDIT", 100, "2026-11-02"),
  posting("sale", "tax", "CREDIT", 7, "2026-11-02"),
  posting("pay", "tax", "DEBIT", 10, "2026-11-20"),
  posting("pay", "bank", "CREDIT", 10, "2026-11-20"),
  posting("later", "tax", "CREDIT", 3, "2026-12-05")
];

describe("salesTaxSummary", () => {
  test("opening balance, the period's sales and tax, and what is still owed", () => {
    const report = salesTaxSummary(postings, new Set(["tax"]), new Set(["income"]), "2026-11-01", "2026-11-30");
    expect(report.opening).toBe(5);
    expect(report.lines.map((l) => [l.transactionId, l.sales, l.collected, l.paid, l.balance])).toEqual([["sale", 100, 7, 0, 12], ["pay", 0, 0, 10, 2]]);
    expect([report.sales, report.collected, report.paid, report.balance]).toEqual([100, 7, 10, 2]);
  });
});
