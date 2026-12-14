import { describe, expect, test } from "bun:test";
import type { Transaction } from "@/modules/accounting/domain/models";
import { postingsByClassOrLocation, transactionsByClassOrLocation, usedClassesAndLocations } from "./class-filter";

const txn = (id: string, location: string, lines: [string, string][]) =>
  ({ id, status: "POSTED", transactionDate: "2026-11-01", details: location ? { location } : {}, postings: lines.map(([accountId, cls]) => ({ accountId, type: "DEBIT", amount: 1, details: cls ? { class: cls } : {} })) }) as unknown as Transaction;

const all = [txn("a", "North", [["x", "Retail"], ["y", ""]]), txn("b", "", [["x", "Online"]])];

describe("class and location filters", () => {
  test("class keeps lines, location keeps whole transactions", () => {
    expect(postingsByClassOrLocation(all, "class", "retail").map((p) => [p.transactionId, p.accountId])).toEqual([["a", "x"]]);
    expect(postingsByClassOrLocation(all, "location", "north").map((p) => p.accountId)).toEqual(["x", "y"]);
  });
  test("lists what has been used", () => {
    expect(usedClassesAndLocations(all)).toEqual({ classes: ["Online", "Retail"], locations: ["North"] });
  });
});

describe("line locations", () => {
  test("a line's own location wins over the transaction's", () => {
    const entry = {
      status: "POSTED",
      details: { location: "North" },
      postings: [
        { accountId: "rent", type: "DEBIT", amount: 40, details: { location: "South" } },
        { accountId: "rent", type: "CREDIT", amount: 40 }
      ]
    } as unknown as Parameters<typeof transactionsByClassOrLocation>[0][number];
    expect(transactionsByClassOrLocation([entry], "location", "south")[0]!.postings.map((p) => p.type)).toEqual(["DEBIT"]);
    expect(transactionsByClassOrLocation([entry], "location", "north")[0]!.postings.map((p) => p.type)).toEqual(["CREDIT"]);
  });
});
