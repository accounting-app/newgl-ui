import { describe, expect, test } from "bun:test";

import { describeFilters, suggestedLabel } from "./describe";

const id = "2a0deac7-04f4-47a1-941e-f82b1e44ce0a";
const nameOf = (value: string) => (value === id ? "Cash" : undefined);

describe("bookmark descriptions", () => {
  test("ids become names and filters read as words", () => {
    expect(describeFilters(`/all-apps/bank-transactions?accountId=${id}&tab=POSTED&q=rent`, nameOf)).toEqual(["Account: Cash", "Posted", "Search “rent”"]);
    expect(describeFilters("/reports/profit-loss?accountingMethod=accrual&reportPeriod=this_month", nameOf)).toEqual(["Accrual basis", "Period: This month"]);
  });

  test("unknown ids and unreadable values are never shown raw", () => {
    expect(describeFilters("/x?accountId=11111111-1111-1111-1111-111111111111&nameId=abc", nameOf)).toEqual([]);
    expect(describeFilters("/register?filter=%7Bbroken", nameOf)).toEqual(["Filtered"]);
  });

  test("the suggested name tells two views apart", () => {
    expect(suggestedLabel("Bank Transactions", ["Account: Cash", "Posted"])).toBe("Bank Transactions – Cash");
    expect(suggestedLabel("Home", [])).toBe("Home");
  });
});
