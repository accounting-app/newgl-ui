import { expect, test } from "bun:test";
import { planChanges, replaceText, updateBody } from "./find-replace";
import type { Transaction } from "@/modules/accounting/domain/models";

const txn = (over: Partial<Transaction>) => ({ id: "t1", type: "EXPENSE", status: "POSTED", transactionDate: "2026-12-01", postings: [{ accountId: "a", type: "DEBIT", amount: 5, description: "Office Depot paper" }, { accountId: "b", type: "CREDIT", amount: 5 }], ...over }) as Transaction;
const opts = { find: "office depot", replace: "OfficeMax", matchCase: false, fields: { memo: true, description: true, payee: true } };

test("replaces text with or without case", () => {
  expect(replaceText("Office Depot", opts)).toBe("OfficeMax");
  expect(replaceText("Office Depot", { ...opts, matchCase: true })).toBe("Office Depot");
  expect(replaceText("a.b a.b", { find: ".", replace: "-", matchCase: true })).toBe("a-b a-b");
});
test("plans changes by field, skipping voided and out of range", () => {
  const list = [txn({ memo: "Office Depot", payee: "Office Depot" }), txn({ id: "t2", status: "VOIDED", memo: "Office Depot" }), txn({ id: "t3", transactionDate: "2025-01-01", memo: "Office Depot" })];
  const changes = planChanges(list, { ...opts, from: "2026-01-01" });
  expect(changes.map((c) => `${c.transactionId}:${c.field}`)).toEqual(["t1:memo", "t1:payee", "t1:description"]);
  expect(planChanges(list, { ...opts, from: "2026-01-01", fields: { memo: true, description: false, payee: false } }).length).toBe(1);
});
test("update body keeps amounts and applies the text", () => {
  const t = txn({ memo: "Office Depot" });
  const body = updateBody(t, planChanges([t], opts));
  expect(body.memo).toBe("OfficeMax");
  expect(body.postings[0]).toEqual({ accountId: "a", type: "DEBIT", amount: 5, description: "OfficeMax paper" });
  expect(body.postings[1]).toEqual(t.postings[1]);
});

import { planMemoTool } from "./find-replace";
test("memo tool both ways", () => {
  const t = txn({ memo: "Rent" });
  expect(planMemoTool([t], "memo-to-lines", {}).map((c) => [c.lineIndex, c.after])).toEqual([[0, "Rent"], [1, "Rent"]]);
  expect(planMemoTool([txn({ memo: "x" })], "lines-to-memo", {})[0]?.after).toBe("Office Depot paper");
  expect(planMemoTool([txn({ memo: "Office Depot paper" })], "lines-to-memo", {})).toEqual([]);
});
