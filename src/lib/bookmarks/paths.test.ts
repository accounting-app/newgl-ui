import { describe, expect, test } from "bun:test";

import { isAppPath, samePage, toAppPath } from "./paths";
import { withParams } from "../url-state";

describe("bookmark addresses", () => {
  test("app paths with filters are fine; outside and script addresses are not", () => {
    expect(isAppPath("/reports/profit-loss?accountingMethod=cash&reportPeriod=this_month")).toBe(true);
    for (const bad of ["", "reports", "//evil.com", "https://evil.com", "javascript:alert(1)", "/\\evil.com", "/a\nb"]) expect(isAppPath(bad)).toBe(false);
  });

  test("a pasted link to this app is shortened to its path", () => {
    const origin = "http://localhost:3010";
    expect(toAppPath(` ${origin}/register?accountId=1 `, origin)).toBe("/register?accountId=1");
    expect(toAppPath(origin, origin)).toBe("/");
    expect(toAppPath("https://other.com/register", origin)).toBeNull();
    expect(toAppPath(`${origin}.evil.com/x`, origin)).toBeNull();
    expect(toAppPath(`${origin}//evil.com`, origin)).toBeNull();
  });

  test("the same view counts as saved however its address is written", () => {
    expect(samePage("/reports/profit-loss?accountingMethod=cash", "/reports/profit-loss")).toBe(true);
    expect(samePage("/reports/profit-loss?accountingMethod=accrual", "/reports/profit-loss")).toBe(false);
    expect(samePage("/a?tab=1&q=rent", "/a?q=rent&tab=1")).toBe(true);
    expect(samePage("/a?q=rent", "/a")).toBe(false);
    expect(samePage("/all-apps/sales-get-paid/sales-transactions", "/all-apps/sales-get-paid/sales-transactions?saleType=all&status=all&date=d-30")).toBe(true);
  });

  test("filters are added to and removed from an address", () => {
    expect(withParams("/a?keep=1&q=old", [{ name: "q", value: "rent" }, { name: "tab", value: "POSTED" }])).toBe("/a?keep=1&q=rent&tab=POSTED");
    expect(withParams("/a?q=old", [{ name: "q", value: null }])).toBe("/a");
  });
});
