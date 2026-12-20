import type { Invoice } from "@/lib/services/invoices-service";
import type { Transaction } from "@/modules/accounting/domain/models";

export type FunnelStage = { total: number; count: number };

const debitCents = (txn: Transaction) => txn.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + Math.round(p.amount * 100), 0);

/**
 * QuickBooks' Sales & Get Paid funnel for a date range:
 * Not Paid is what open invoices still owe; Paid is every sales receipt and payment received (the same
 * rows Sales transactions shows as Paid or Unapplied); Deposited is what was put into the bank by deposits.
 */
export function salesFunnel(invoices: Invoice[], transactions: Transaction[], range: { from: string; to: string }): { notPaid: FunnelStage; paid: FunnelStage; deposited: FunnelStage } {
  const inRange = (date: string) => date >= range.from && date <= range.to;
  const posted = transactions.filter((t) => t.status === "POSTED" && inRange(t.transactionDate));
  const sum = (type: string) => {
    const rows = posted.filter((t) => t.type === type);
    return { cents: rows.reduce((total, t) => total + debitCents(t), 0), count: rows.length };
  };
  const unpaid = invoices.filter((i) => i.status === "OPEN" && i.openBalance > 0 && inRange(i.invoiceDate));
  const receipts = sum("SALES_RECEIPT");
  const payments = sum("RECEIVE_PAYMENT");
  const deposits = sum("DEPOSIT");
  return {
    notPaid: { total: unpaid.reduce((t, i) => t + Math.round(i.openBalance * 100), 0) / 100, count: unpaid.length },
    paid: { total: (receipts.cents + payments.cents) / 100, count: receipts.count + payments.count },
    deposited: { total: deposits.cents / 100, count: deposits.count }
  };
}
