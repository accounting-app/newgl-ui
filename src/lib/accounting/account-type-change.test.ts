import { expect, test } from "bun:test";
import { typeChangeBlocker, typeChoices } from "./account-type-change";

test("an account can become any type in its own group", () => {
  expect(typeChoices("BANK")).toEqual(["BANK", "OTHER_CURRENT_ASSET", "FIXED_ASSET"]);
  expect(typeChoices("OTHER_EXPENSE")).toEqual(["OTHER_EXPENSE", "EXPENSE"]);
});
test("receivable, payable and equity stay as they are", () => {
  for (const c of ["ACCOUNTS_RECEIVABLE", "ACCOUNTS_PAYABLE", "EQUITY"] as const) expect(typeChoices(c)).toEqual([c]);
});
test("blockers: sub-account, locked, fixed type", () => {
  expect(typeChangeBlocker({ name: "A:B", category: "BANK", locked: false })).toContain("parent");
  expect(typeChangeBlocker({ name: "A", category: "BANK", locked: true })).toContain("Unlock");
  expect(typeChangeBlocker({ name: "A", category: "EQUITY", locked: false })).toContain("can't change");
  expect(typeChangeBlocker({ name: "A", category: "BANK", locked: false })).toBeNull();
});
