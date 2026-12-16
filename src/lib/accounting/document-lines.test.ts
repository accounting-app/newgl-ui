import { describe, expect, test } from "bun:test";

import { blankLine, draftTotals, toDocumentLines, toDraftLines, withQtyRate } from "./document-lines";

describe("document lines", () => {
  test("quantity times rate fills the amount", () => {
    expect(withQtyRate(withQtyRate(blankLine(1), { qty: "3" }), { rate: "12.5" }).amount).toBe("37.50");
  });

  test("tax applies to taxable lines only", () => {
    const lines = [{ ...blankLine(1), amount: "100" }, { ...blankLine(2), amount: "40", taxable: true }];
    expect(draftTotals(lines, "7")).toEqual({ subtotal: 140, tax: 2.8, total: 142.8, discount: 0, shipping: 0 });
  });

  test("a discount lowers the taxed amount, and shipping is added after", () => {
    const lines = [{ ...blankLine(1), amount: "100", taxable: true }];
    expect(draftTotals(lines, "10", { discount: { type: "PERCENT", value: 10 }, shippingFee: 5 })).toEqual({ subtotal: 100, tax: 9, total: 104, discount: 10, shipping: 5 });
    expect(draftTotals(lines, "10", { discount: { type: "AMOUNT", value: 500 } }).total).toBe(0);
  });

  test("empty lines are not saved and a single-amount document opens as one line", () => {
    expect(toDocumentLines([blankLine(1), { ...blankLine(2), amount: "5" }])).toHaveLength(1);
    expect(toDraftLines({ amount: 20, productServiceId: "p" })).toEqual([{ ...blankLine(1), productServiceId: "p", amount: "20.00" }]);
  });
});
