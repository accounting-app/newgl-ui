import { expect, test } from "bun:test";
import { BULK_TEMPLATE, parseBulkRows } from "./register-bulk";

const accounts = [{ id: "a1", name: "Office Supplies" }, { id: "a2", name: "Sales" }];

test("the template parses into one payment and one deposit", () => {
  const r = parseBulkRows(BULK_TEMPLATE, accounts);
  if (typeof r === "string") throw new Error(r);
  expect(r.errors).toEqual([]);
  expect(r.rows.map((x) => [x.transactionDate, x.amount, x.categoryAccountId, x.referenceNumber])).toEqual([["2026-12-20", -45.2, "a1", "1001"], ["2026-12-21", 500, "a2", undefined]]);
});
test("bad lines are listed, good ones kept", () => {
  const r = parseBulkRows("Date,Payee,Payment,Deposit,Category\n13/45/2026,x,1,,Sales\n12/01/2026,x,5,6,Sales\n12/01/2026,x,5,,Nope\n12/01/2026,x,5,,sales", accounts);
  if (typeof r === "string") throw new Error(r);
  expect(r.errors.length).toBe(3);
  expect(r.rows.length).toBe(1);
});
test("missing headings", () => {
  expect(typeof parseBulkRows("a,b\n1,2", accounts)).toBe("string");
});
