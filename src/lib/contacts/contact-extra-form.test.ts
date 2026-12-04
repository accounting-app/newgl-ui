import { describe, expect, test } from "bun:test";
import { contactExtraFormFrom, contactExtraInput, contactExtraPatch, emptyContactExtraForm, parseOpeningBalance } from "./contact-extra-form";

describe("contact extra form", () => {
  test("amounts are read from typed text", () => {
    expect(parseOpeningBalance("1,250.5")).toBe(1250.5);
    expect(parseOpeningBalance(" $80 ")).toBe(80);
    expect(parseOpeningBalance("")).toBeNull();
    expect(parseOpeningBalance("0")).toBeNull();
    expect(parseOpeningBalance("abc")).toBeNull();
  });

  test("a new contact sends only what was filled in", () => {
    expect(contactExtraInput(emptyContactExtraForm())).toEqual({});
    const form = { openingBalance: "150", openingBalanceDate: "2026-01-01", customValues: { a: " West ", b: "" } };
    expect(contactExtraInput(form)).toEqual({ openingBalance: 150, openingBalanceDate: "2026-01-01", customValues: { a: "West" } });
  });

  test("an edit sends only what changed", () => {
    const original = contactExtraFormFrom({ openingBalance: 150, openingBalanceDate: "2026-01-01", customValues: { a: "West", b: "x" } });
    expect(contactExtraPatch(original, { ...original })).toEqual({});
    expect(contactExtraPatch(original, { ...original, openingBalance: "90" })).toEqual({ openingBalance: 90 });
    expect(contactExtraPatch(original, { ...original, openingBalance: "" })).toEqual({ openingBalance: null });
    expect(contactExtraPatch(original, { ...original, customValues: { a: "East", b: "" } })).toEqual({ customValues: { a: "East", b: "" } });
  });

  test("a date picked for a contact with no balance is not sent on its own", () => {
    const original = emptyContactExtraForm();
    expect(contactExtraPatch(original, { ...original, openingBalanceDate: "2026-02-02" })).toEqual({});
  });
});
