import { describe, expect, test } from "bun:test";
import { buildAutofill, matchVendor, type ExtractedDocument } from "./autofill";

const vendors = [{ id: "v1", name: "Acme Supplies" }, { id: "v2", name: "Beta, LLC" }];
const doc: ExtractedDocument = { vendor: "ACME Supplies Inc.", documentNumber: "INV-9", date: "2026-12-01", dueDate: null, total: 125.5, memo: "Office", lines: [{ description: "Paper", amount: 100 }, { description: "Toner", amount: 25.5 }] };

describe("autofill", () => {
  test("matches vendors loosely", () => {
    expect(matchVendor("acme supplies", vendors)).toBe("v1");
    expect(matchVendor("ACME Supplies Inc.", vendors)).toBe("v1");
    expect(matchVendor("Beta LLC", vendors)).toBe("v2");
    expect(matchVendor("Gamma", vendors)).toBeUndefined();
    expect(matchVendor(null, vendors)).toBeUndefined();
  });
  test("fills the form and keeps categories empty", () => {
    expect(buildAutofill(doc, vendors)).toEqual({ vendorId: "v1", billDate: "2026-12-01", dueDate: "2026-12-01", documentNumber: "INV-9", memo: "Office", lines: [{ description: "Paper", amount: "100.00" }, { description: "Toner", amount: "25.50" }] });
  });
  test("unknown vendor is reported, not created; total alone becomes one line", () => {
    const fill = buildAutofill({ ...doc, vendor: "Gamma Co", lines: [] }, vendors);
    expect(fill.vendorId).toBeUndefined();
    expect(fill.unknownVendor).toBe("Gamma Co");
    expect(fill.lines).toEqual([{ description: "Office", amount: "125.50" }]);
  });
});
