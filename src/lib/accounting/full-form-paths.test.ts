import { describe, expect, test } from "bun:test";
import { copyFormHref } from "./full-form-paths";

describe("copyFormHref", () => {
  test("opens the type's form with the source id", () => expect(copyFormHref("EXPENSE", "abc")).toBe("/expense?copyFrom=abc"));
  test("payments can be copied too", () => {
    expect(copyFormHref("RECEIVE_PAYMENT", "abc")).toBe("/recvpayment?copyFrom=abc");
    expect(copyFormHref("BILL_PAYMENT", "abc")).toBe("/billpayment?copyFrom=abc");
  });
});
