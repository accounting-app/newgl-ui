import { describe, expect, test } from "bun:test";
import { balanceFor, payableBalanceByPayee } from "./vendor-balance";

const AP = "ap";
const isAp = (id: string) => id === AP;
const txn = (payee: string | undefined, postings: [string, "DEBIT" | "CREDIT", number][], status = "POSTED") => ({
  payee,
  status,
  postings: postings.map(([accountId, type, amount]) => ({ accountId, type, amount }))
});

describe("payableBalanceByPayee", () => {
  test("a bill adds to what is owed and its payment takes it away", () => {
    const b = payableBalanceByPayee([txn("Airtek", [["exp", "DEBIT", 50], [AP, "CREDIT", 50]]), txn("Airtek", [[AP, "DEBIT", 20], ["cash", "CREDIT", 20]])], isAp);
    expect(balanceFor(b, "Airtek")).toBe(30);
  });
  test("a payment with no bill leaves a negative balance, like QuickBooks", () => {
    const b = payableBalanceByPayee([txn("Acme Supplies", [[AP, "DEBIT", 90], ["cash", "CREDIT", 90]])], isAp);
    expect(balanceFor(b, "Acme Supplies")).toBe(-90);
  });
  test("matches names ignoring case and spaces, and ignores voided, unnamed and non-payable entries", () => {
    const b = payableBalanceByPayee(
      [txn(" airtek ", [[AP, "CREDIT", 10]]), txn("Airtek", [[AP, "CREDIT", 99]], "VOIDED"), txn(undefined, [[AP, "CREDIT", 5]]), txn("Airtek", [["exp", "DEBIT", 7], ["cash", "CREDIT", 7]])],
      isAp
    );
    expect(balanceFor(b, "AIRTEK")).toBe(10);
    expect(balanceFor(b, "Nobody")).toBe(0);
  });
  test("adds cents without floating point drift", () => {
    const b = payableBalanceByPayee([txn("V", [[AP, "CREDIT", 0.1]]), txn("V", [[AP, "CREDIT", 0.2]])], isAp);
    expect(balanceFor(b, "V")).toBe(0.3);
  });
});
