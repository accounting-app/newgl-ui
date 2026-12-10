import { describe, expect, test } from "bun:test";
import type { Account, Transaction } from "@/modules/accounting/domain/models";
import { amountInWords } from "./amount-in-words";
import { billFormPrintHtml, remittanceAdviceHtml, transactionPrintHtml } from "./transaction-print";

const accounts = [
  { id: "bank", name: "Cash" },
  { id: "ads", name: "Advertising" }
] as Account[];
const check = {
  type: "CHECK",
  transactionDate: "2026-11-27",
  referenceNumber: "12",
  sourceAccountId: "bank",
  payee: "A <B>",
  postings: [
    { accountId: "ads", type: "DEBIT", amount: 1105.07 },
    { accountId: "bank", type: "CREDIT", amount: 1105.07 }
  ]
} as unknown as Transaction;

describe("amountInWords", () => {
  test("writes dollars and cents", () => {
    expect(amountInWords(0.5)).toBe("Zero and 50/100");
    expect(amountInWords(21)).toBe("Twenty-One and 00/100");
    expect(amountInWords(1105.07)).toBe("One Thousand One Hundred Five and 07/100");
    expect(amountInWords(2000000)).toBe("Two Million and 00/100");
  });
});

describe("transactionPrintHtml", () => {
  test("prints a check with the written amount, escaping names", () => {
    const html = transactionPrintHtml(check, accounts, "Acme", "check");
    expect(html).toContain("One Thousand One Hundred Five and 07/100");
    expect(html).toContain("A &lt;B&gt;");
    expect(html).toContain("Advertising");
    expect(html).not.toContain("A <B>");
  });

  test("check type and alignment come from the saved setup", () => {
    const voucher = transactionPrintHtml(check, accounts, "Acme", "check", new Map(), { checkType: "voucher", offsetXmm: 3.5, offsetYmm: -2 });
    expect(voucher).toContain("left:3.5mm;top:-2mm");
    expect(voucher.match(/class="stub"/g)?.length).toBe(2);
    const standard = transactionPrintHtml(check, accounts, "Acme", "check", new Map(), { checkType: "standard", offsetXmm: 0, offsetYmm: 0 });
    expect(standard.match(/class="stub"/g)).toBeNull();
  });

  test("lists debits and credits for a journal entry", () => {
    const html = transactionPrintHtml({ ...check, type: "JOURNAL_ENTRY" }, accounts, "Acme");
    expect(html).toContain("Debits");
    expect(html).toContain("Total $1,105.07");
  });
});

describe("remittanceAdviceHtml", () => {
  const payment = { type: "BILL_PAYMENT", transactionDate: "2026-12-01", payee: "Acme <Co>", referenceNumber: "1001", memo: "" } as Transaction;
  const html = remittanceAdviceHtml(payment, "My Co", [
    { number: "B-1", date: "2026-11-01", amount: 100 },
    { number: "", date: "2026-11-15", amount: 50.5 }
  ]);
  test("lists each bill and the total", () => {
    expect(html).toContain("Bill # B-1");
    expect(html).toContain("11/15/2026");
    expect(html).toContain("150.50");
  });
  test("escapes the payee", () => expect(html).toContain("Acme &lt;Co&gt;"));
});

test("billFormPrintHtml lists the lines, total and memo", () => {
  const html = billFormPrintHtml({ vendorName: "A & B", billNo: "7", billDate: "2026-12-01", dueDate: "2026-12-31", memo: "thanks", total: 30, lines: [{ category: "Rent", description: "Dec", amount: 30 }] });
  expect(html).toContain("A &amp; B");
  expect(html).toContain("12/31/2026");
  expect(html).toContain("30.00");
  expect(html).toContain("thanks");
});
