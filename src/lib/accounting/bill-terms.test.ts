import { describe, expect, test } from "bun:test";
import { addDaysIso, dueDateForTerms } from "./bill-terms";

describe("bill terms", () => {
  test("Net 30 adds thirty days across a month end", () => {
    expect(dueDateForTerms("2026-01-15", "NET_30")).toBe("2026-02-14");
  });
  test("Due on receipt keeps the bill date", () => {
    expect(dueDateForTerms("2026-03-05", "RECEIPT")).toBe("2026-03-05");
  });
  test("crosses a year end and a leap day", () => {
    expect(addDaysIso("2026-12-20", 15)).toBe("2027-01-04");
    expect(addDaysIso("2028-02-20", 15)).toBe("2028-03-06");
  });
  test("unknown terms or a bad date change nothing", () => {
    expect(dueDateForTerms("2026-01-15", "")).toBeUndefined();
    expect(addDaysIso("not a date", 5)).toBe("not a date");
  });
});
