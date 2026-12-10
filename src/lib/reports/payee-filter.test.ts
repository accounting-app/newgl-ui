import { describe, expect, test } from "bun:test";
import { filterPostingsByPayee, payeeByTransaction } from "@/lib/reports/payee-filter";
import type { LedgerPosting } from "@/modules/accounting/domain/models";

describe("payee filter", () => {
  const payees = payeeByTransaction(
    [{ id: "t1", payee: "Airtek" }, { id: "t2", payee: "  " }],
    [{ customerId: "c1", postedTransactionId: "inv-entry", payments: [{ transactionId: "inv-pay" }] }],
    [{ vendorId: "v1", postedTransactionId: "bill-entry", payments: [] }],
    new Map([["c1", "John Doe"]]),
    new Map([["v1", "Airtek"]])
  );

  test("maps payees, and the entry and payment transactions of invoices and bills", () => {
    expect(payees.get("t1")).toBe("Airtek");
    expect(payees.has("t2")).toBe(false);
    expect(payees.get("inv-entry")).toBe("John Doe");
    expect(payees.get("inv-pay")).toBe("John Doe");
    expect(payees.get("bill-entry")).toBe("Airtek");
  });

  test("keeps only that name's postings", () => {
    const postings = ["t1", "inv-pay", "other"].map((transactionId) => ({ transactionId }) as LedgerPosting);
    expect(filterPostingsByPayee(postings, payees, "airtek").map((p) => p.transactionId)).toEqual(["t1"]);
    expect(filterPostingsByPayee(postings, payees, "John Doe").map((p) => p.transactionId)).toEqual(["inv-pay"]);
  });
});
