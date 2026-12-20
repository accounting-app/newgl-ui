import type { Transaction } from "@/modules/accounting/domain/models";
import type { ListData } from "@/lib/export/list-export";

// Payments waiting in Undeposited Funds, for the Bank Deposit form. A payment counts as deposited once a saved deposit
// has a line that points back at it (line details "fromTxn").

export type UndepositedItem = { id: string; date: string; payee: string; ref: string; memo: string; method: string; amount: number };

type Txn = Pick<Transaction, "id" | "type" | "status" | "transactionDate" | "payee" | "referenceNumber" | "memo" | "postings"> & { paymentMethod?: string };

export function undepositedItems(txns: Txn[], undepositedAccountId: string): UndepositedItem[] {
  const deposited = new Set<string>();
  for (const t of txns) {
    if (t.type !== "DEPOSIT" || t.status === "VOIDED") continue;
    for (const p of t.postings) if (p.details?.fromTxn) deposited.add(p.details.fromTxn);
  }
  const items: UndepositedItem[] = [];
  for (const t of txns) {
    if (t.status !== "POSTED" || t.type === "DEPOSIT" || deposited.has(t.id)) continue;
    const cents = t.postings.filter((p) => p.accountId === undepositedAccountId).reduce((sum, p) => sum + (p.type === "DEBIT" ? Math.round(p.amount * 100) : -Math.round(p.amount * 100)), 0);
    if (cents <= 0) continue;
    items.push({ id: t.id, date: t.transactionDate, payee: t.payee ?? "", ref: t.referenceNumber ?? "", memo: t.memo ?? "", method: t.paymentMethod ?? "", amount: cents / 100 });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function filterUndeposited(items: UndepositedItem[], filter: { from: string; method: string }): UndepositedItem[] {
  return items.filter((i) => (!filter.from || i.date >= filter.from) && (!filter.method || i.method === filter.method));
}

export function undepositedList(items: UndepositedItem[]): ListData {
  return {
    title: "Undeposited payments",
    columns: ["Date", "Received from", "Ref No.", "Payment method", "Memo", "Amount"],
    rows: items.map((i) => [i.date, i.payee, i.ref, i.method, i.memo, i.amount.toFixed(2)])
  };
}
