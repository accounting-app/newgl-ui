import { expect, test } from "bun:test";
import { filterUndeposited, undepositedItems, undepositedList } from "./undeposited";

const U = "u1";
const pay = (id: string, date: string, amount: number, method = "") => ({ id, type: "RECEIVE_PAYMENT", status: "POSTED", transactionDate: date, payee: "Acme", paymentMethod: method, postings: [{ accountId: U, type: "DEBIT", amount }, { accountId: "ar", type: "CREDIT", amount }] }) as never;

test("items still waiting in undeposited funds", () => {
  const dep = { id: "d1", type: "DEPOSIT", status: "POSTED", transactionDate: "2026-12-05", postings: [{ accountId: "bank", type: "DEBIT", amount: 10 }, { accountId: U, type: "CREDIT", amount: 10, details: { fromTxn: "p1" } }] } as never;
  const items = undepositedItems([pay("p1", "2026-12-01", 10), pay("p2", "2026-12-03", 25.5, "Check"), dep], U);
  expect(items.map((i) => i.id)).toEqual(["p2"]);
  expect(filterUndeposited(items, { from: "2026-12-04", method: "" })).toEqual([]);
  expect(filterUndeposited(items, { from: "", method: "Check" }).length).toBe(1);
  expect(undepositedList(items).rows[0]).toEqual(["2026-12-03", "Acme", "", "Check", "", "25.50"]);
});
test("a voided deposit frees its payments again", () => {
  const dep = { id: "d1", type: "DEPOSIT", status: "VOIDED", transactionDate: "2026-12-05", postings: [{ accountId: U, type: "CREDIT", amount: 10, details: { fromTxn: "p1" } }] } as never;
  expect(undepositedItems([pay("p1", "2026-12-01", 10), dep], U).length).toBe(1);
});
