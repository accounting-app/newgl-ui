import { describe, expect, test } from "bun:test";
import { creditPostings } from "./credit-postings";

const lines = [
  { accountId: "inc1", amountCents: 1000 },
  { accountId: "inc2", amountCents: 550, description: "Late fee" }
];

describe("creditPostings", () => {
  test("a credit memo debits income and credits receivables", () => {
    const p = creditPostings("creditmemo", { control: "ar", bankId: "", lines, totalCents: 1550 });
    expect(p).toEqual([
      { accountId: "inc1", amount: 10, type: "DEBIT" },
      { accountId: "inc2", amount: 5.5, description: "Late fee", type: "DEBIT" },
      { accountId: "ar", type: "CREDIT", amount: 15.5 }
    ]);
  });
  test("a vendor credit debits payables and credits the expense lines", () => {
    const p = creditPostings("vendorcredit", { control: "ap", bankId: "", lines, totalCents: 1550 });
    expect(p[0]).toEqual({ accountId: "ap", type: "DEBIT", amount: 15.5 });
    expect(p.slice(1).every((x) => x.type === "CREDIT")).toBe(true);
  });
  test("a credit card credit debits the card", () => {
    expect(creditPostings("cccredit", { control: "card", bankId: "", lines, totalCents: 1550 })[0]).toEqual({ accountId: "card", type: "DEBIT", amount: 15.5 });
  });
  test("paying down a card debits the card and credits the bank", () => {
    expect(creditPostings("paydown", { control: "card", bankId: "bank", lines: [], totalCents: 2500 })).toEqual([
      { accountId: "card", type: "DEBIT", amount: 25 },
      { accountId: "bank", type: "CREDIT", amount: 25 }
    ]);
  });
});
