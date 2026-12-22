import { expect, test } from "bun:test";
import { debtSchedule, monthlyPayment } from "./debt-schedule";

test("payment and schedule pay the loan off", () => {
  expect(monthlyPayment(12000, 0, 12)).toBe(1000);
  const rows = debtSchedule(10000, 6, 12, "2026-01-31");
  expect(rows).toHaveLength(12);
  expect(rows[0]!.date).toBe("2026-01-31");
  expect(rows[1]!.date).toBe("2026-02-28");
  expect(rows[11]!.balance).toBe(0);
  expect(Math.round(rows.reduce((s, r) => s + r.principal, 0) * 100)).toBe(1_000_000);
});
