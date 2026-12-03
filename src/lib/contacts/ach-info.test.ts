import { describe, expect, test } from "bun:test";
import { accountNumberError, lastFour, maskedAccount, routingNumberError } from "./ach-info";

describe("ACH info", () => {
  test("account numbers are 5-17 digits; empty is fine", () => {
    expect(accountNumberError("")).toBeNull();
    expect(accountNumberError("12345")).toBeNull();
    expect(accountNumberError("12345678901234567")).toBeNull();
    expect(accountNumberError("1234")).not.toBeNull();
    expect(accountNumberError("123456789012345678")).not.toBeNull();
    expect(accountNumberError("12ab56")).not.toBeNull();
  });
  test("routing numbers are exactly 9 digits", () => {
    expect(routingNumberError("")).toBeNull();
    expect(routingNumberError("021000021")).toBeNull();
    expect(routingNumberError("02100002")).not.toBeNull();
    expect(routingNumberError("0210000211")).not.toBeNull();
  });
  test("only the last four digits are kept and shown", () => {
    expect(lastFour("1234 5678-9012")).toBe("9012");
    expect(maskedAccount("9012")).toBe("•••• 9012");
    expect(maskedAccount(undefined)).toBe("");
  });
});
