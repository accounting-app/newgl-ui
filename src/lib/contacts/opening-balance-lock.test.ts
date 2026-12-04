import { describe, expect, test } from "bun:test";
import { openingBalanceLocked } from "./opening-balance-lock";

describe("openingBalanceLocked", () => {
  test("a new contact is never locked", () => expect(openingBalanceLocked(undefined, true)).toBe(false));
  test("locked once it has an opening balance", () => expect(openingBalanceLocked({ openingBalance: 150 }, false)).toBe(true));
  test("locked once it has other transactions", () => expect(openingBalanceLocked({}, true)).toBe(true));
  test("open for an existing contact with neither", () => expect(openingBalanceLocked({ openingBalance: 0 }, false)).toBe(false));
});
