import { describe, expect, test } from "bun:test";

import { blankLine, draftTotals, toDocumentLines, toDraftLines, withQtyRate } from "./document-lines";

describe("document lines", () => {
  test("quantity times rate fills the amount", () => {
    expect(withQtyRate(withQtyRate(blankLine(1), { qty: "3" }), { rate: "12.5" }).amount).toBe("37.50");
  });

  test("tax applies to taxable lines only", () => {
    const lines = [{ ...blankLine(1), amount: "100" }, { ...blankLine(2), amount: "40", taxable: true }];
    expect(draftTotals(lines, "7")).toEqual({ subtotal: 140, tax: 2.8, total: 142.8 });
  });

  test("empty lines are not saved and a single-amount document opens as one line", () => {
    expect(toDocumentLines([blankLine(1), { ...blankLine(2), amount: "5" }])).toHaveLength(1);
    expect(toDraftLines({ amount: 20, productServiceId: "p" })).toEqual([{ ...blankLine(1), productServiceId: "p", amount: "20.00" }]);
  });
});
