import type { LedgerPosting } from "@/modules/accounting/domain/models";

export type SalesTaxLine = {
  transactionId: string;
  date: string;
  number: string;
  /** Sales booked by the transaction that collected the tax (its income credits). */
  sales: number;
  collected: number;
  /** Tax paid to the agency, or taken back by a credit or a void. */
  paid: number;
  balance: number;
};

export type SalesTaxSummary = { opening: number; lines: SalesTaxLine[]; sales: number; collected: number; paid: number; balance: number };

const cents = (value: number) => Math.round(value * 100);

/** Every movement of the Sales Tax Payable account between two dates, with what is still owed. */
export function salesTaxSummary(postings: LedgerPosting[], taxAccountIds: Set<string>, incomeAccountIds: Set<string>, from: string, to: string): SalesTaxSummary {
  const posted = postings.filter((p) => p.status === "POSTED");
  const byTransaction = new Map<string, LedgerPosting[]>();
  for (const p of posted) byTransaction.set(p.transactionId, [...(byTransaction.get(p.transactionId) ?? []), p]);

  let opening = 0;
  const rows: (Omit<SalesTaxLine, "balance">)[] = [];
  for (const [transactionId, all] of byTransaction) {
    const tax = all.filter((p) => taxAccountIds.has(p.accountId));
    if (tax.length === 0) continue;
    const date = tax[0]!.postingDate.slice(0, 10);
    const collected = tax.filter((p) => p.entryType === "CREDIT").reduce((sum, p) => sum + cents(p.amount), 0);
    const paid = tax.filter((p) => p.entryType === "DEBIT").reduce((sum, p) => sum + cents(p.amount), 0);
    if (from && date < from) {
      opening += collected - paid;
      continue;
    }
    if (to && date > to) continue;
    const sales = collected > 0 ? all.filter((p) => incomeAccountIds.has(p.accountId) && p.entryType === "CREDIT").reduce((sum, p) => sum + cents(p.amount), 0) : 0;
    rows.push({ transactionId, date, number: tax[0]!.referenceNumber ?? "", sales: sales / 100, collected: collected / 100, paid: paid / 100 });
  }

  // Same day: what was collected comes before what paid it.
  rows.sort((a, b) => a.date.localeCompare(b.date) || Number(a.paid > 0) - Number(b.paid > 0) || a.number.localeCompare(b.number));
  let running = opening;
  const lines = rows.map((row) => {
    running += cents(row.collected) - cents(row.paid);
    return { ...row, balance: running / 100 };
  });
  const total = (key: "sales" | "collected" | "paid") => lines.reduce((sum, line) => sum + cents(line[key]), 0) / 100;
  return { opening: opening / 100, lines, sales: total("sales"), collected: total("collected"), paid: total("paid"), balance: running / 100 };
}
