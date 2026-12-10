import { describe, expect, test } from "bun:test";
import { DEFAULT_CHECK_SETTINGS, sanitizeCheckSettings } from "./check-settings";

describe("sanitizeCheckSettings", () => {
  test("defaults when nothing valid is stored", () => {
    expect(sanitizeCheckSettings(null)).toEqual(DEFAULT_CHECK_SETTINGS);
    expect(sanitizeCheckSettings({ checkType: "weird", offsetXmm: "abc" })).toEqual(DEFAULT_CHECK_SETTINGS);
  });
  test("keeps a standard check and clamps offsets", () => {
    expect(sanitizeCheckSettings({ checkType: "standard", offsetXmm: 99, offsetYmm: -3.14159 })).toEqual({ checkType: "standard", offsetXmm: 25, offsetYmm: -3.1 });
  });
});
