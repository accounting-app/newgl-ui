import { describe, expect, test } from "bun:test";
import { copyFormHref } from "./full-form-paths";

describe("copyFormHref", () => {
  test("opens the type's form with the source id", () => expect(copyFormHref("EXPENSE", "abc")).toBe("/expense?copyFrom=abc"));
  test("payments tied to invoices or bills can't be copied", () => {
    expect(copyFormHref("RECEIVE_PAYMENT", "abc")).toBeNull();
    expect(copyFormHref("BILL_PAYMENT", "abc")).toBeNull();
  });
});
