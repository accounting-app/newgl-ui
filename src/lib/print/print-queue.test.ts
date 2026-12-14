import { describe, expect, test } from "bun:test";

import { checkNumbers, checksPrintHtml, checksToPrint } from "./print-queue";
import type { Transaction } from "@/modules/accounting/domain/models";

const check = (id: string, date: string, extra: Partial<Transaction> = {}) =>
  ({ id, type: "CHECK", status: "POSTED", transactionDate: date, payee: id, details: { printLater: "1" }, postings: [{ accountId: "rent", type: "DEBIT", amount: 5 }, { accountId: "bank", type: "CREDIT", amount: 5 }], ...extra }) as unknown as Transaction;

describe("print queue", () => {
  test("lists only waiting checks, oldest first", () => {
    const all = [check("b", "2026-12-02"), check("a", "2026-12-01"), check("done", "2026-12-01", { details: {} }), check("void", "2026-12-01", { status: "VOIDED" })];
    expect(checksToPrint(all).map((t) => t.id)).toEqual(["a", "b"]);
  });

  test("numbers in order and prints one page each", () => {
    expect(checkNumbers("0099", 3)).toEqual(["0099", "0100", "0101"]);
    const html = checksPrintHtml([check("Ann", "2026-12-01"), check("Bo", "2026-12-02")], ["7", "8"], [], "Acme");
    expect(html.match(/break-before:page/g)?.length).toBe(1);
    expect(html).toContain("No. 8");
    expect(html.match(/<\/body>/g)?.length).toBe(1);
  });
});
