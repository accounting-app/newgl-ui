import { describe, expect, test } from "bun:test";
import { findUnlistedPayees } from "./payee-discovery";

type T = Parameters<typeof findUnlistedPayees>[0][number];
const t = (payee: string | undefined, type: T["type"], date = "2026-01-01", status: T["status"] = "POSTED"): T => ({ payee, type, status, transactionDate: date });

describe("findUnlistedPayees", () => {
  test("suggests vendors for money out and customers for money in", () => {
    const out = findUnlistedPayees([t("Staples", "EXPENSE"), t("Initech LLC", "DEPOSIT"), t("Soylent Co", "REFUND")], []);
    expect(out.map((c) => [c.name, c.suggestedKind])).toEqual([["Initech LLC", "CUSTOMER"], ["Soylent Co", "CUSTOMER"], ["Staples", "VENDOR"]]);
  });
  test("skips names already in a list, ignoring case and spaces", () => {
    expect(findUnlistedPayees([t("Acme Supplies", "EXPENSE")], ["  acme supplies "])).toEqual([]);
  });
  test("skips journal entries, transfers, voided and unnamed transactions", () => {
    const out = findUnlistedPayees([t("Sample Transfer", "TRANSFER"), t("Sample Journal Entry", "JOURNAL_ENTRY"), t("Gone Co", "EXPENSE", "2026-01-01", "VOIDED"), t(undefined, "EXPENSE"), t("  ", "EXPENSE")], []);
    expect(out).toEqual([]);
  });
  test("counts uses, keeps the latest date and goes with the majority", () => {
    const out = findUnlistedPayees([t("Acme", "EXPENSE", "2026-02-01"), t("Acme", "EXPENSE", "2026-03-05"), t("Acme", "DEPOSIT", "2026-01-01")], []);
    expect(out).toEqual([{ name: "Acme", suggestedKind: "VENDOR", uses: 3, lastDate: "2026-03-05" }]);
  });
});
