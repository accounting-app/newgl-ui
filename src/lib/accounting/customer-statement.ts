// What a customer statement shows: the invoices and payments of one customer over a period, as QuickBooks' three statement types.
export type StatementType = "BALANCE_FORWARD" | "OPEN_ITEM" | "TRANSACTION";

export const STATEMENT_TYPE_LABELS: Record<StatementType, string> = {
  BALANCE_FORWARD: "Balance forward",
  OPEN_ITEM: "Open item",
  TRANSACTION: "Transaction statement"
};

export type StatementInvoice = {
  invoiceNumber?: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  /** Payments applied to this invoice, each with the date it was received. */
  payments: { date: string; amount: number }[];
};

export type StatementLine = { date: string; description: string; charge: number; payment: number; balance: number; dueDate?: string };
export type StatementData = { type: StatementType; startDate: string; endDate: string; beginningBalance: number; lines: StatementLine[]; endingBalance: number };

const round = (value: number) => Math.round(value * 100) / 100;
const label = (invoice: StatementInvoice) => (invoice.invoiceNumber ? `Invoice # ${invoice.invoiceNumber}` : "Invoice");

/** What is owed on an invoice at the end of `date` (payments after it do not count yet). */
export function owedOn(invoice: StatementInvoice, date: string): number {
  if (invoice.invoiceDate > date) return 0;
  return round(invoice.amount - invoice.payments.filter((p) => p.date <= date).reduce((sum, p) => sum + p.amount, 0));
}

export function buildStatement(invoices: StatementInvoice[], type: StatementType, startDate: string, endDate: string): StatementData {
  if (type === "OPEN_ITEM") {
    // Only what is still owed at the end date, oldest first.
    const lines = invoices
      .map((invoice) => ({ invoice, owed: owedOn(invoice, endDate) }))
      .filter((row) => row.owed > 0)
      .sort((a, b) => a.invoice.invoiceDate.localeCompare(b.invoice.invoiceDate));
    let balance = 0;
    const out = lines.map(({ invoice, owed }) => {
      balance = round(balance + owed);
      return { date: invoice.invoiceDate, description: label(invoice), charge: owed, payment: 0, balance, dueDate: invoice.dueDate };
    });
    return { type, startDate, endDate, beginningBalance: 0, lines: out, endingBalance: balance };
  }

  const events: { date: string; order: number; description: string; charge: number; payment: number; dueDate?: string }[] = [];
  for (const invoice of invoices) {
    if (invoice.invoiceDate >= startDate && invoice.invoiceDate <= endDate) {
      events.push({ date: invoice.invoiceDate, order: 0, description: label(invoice), charge: invoice.amount, payment: 0, dueDate: invoice.dueDate });
    }
    for (const payment of invoice.payments) {
      if (payment.date >= startDate && payment.date <= endDate) {
        events.push({ date: payment.date, order: 1, description: `Payment${invoice.invoiceNumber ? ` (${label(invoice)})` : ""}`, charge: 0, payment: payment.amount });
      }
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  // The balance forward statement carries what was owed before the period; the transaction statement starts at zero.
  const beginningBalance = type === "BALANCE_FORWARD" ? round(invoices.reduce((sum, invoice) => sum + owedBefore(invoice, startDate), 0)) : 0;
  let balance = beginningBalance;
  const lines = events.map((event) => {
    balance = round(balance + event.charge - event.payment);
    return { ...event, balance };
  });
  return { type, startDate, endDate, beginningBalance, lines, endingBalance: balance };
}

/** What was owed just before `date`. */
function owedBefore(invoice: StatementInvoice, date: string): number {
  if (invoice.invoiceDate >= date) return 0;
  return round(invoice.amount - invoice.payments.filter((p) => p.date < date).reduce((sum, p) => sum + p.amount, 0));
}

/** The next statement number: the highest used so far plus one. */
export function nextStatementNumber(numbers: string[]): string {
  const max = numbers.reduce((top, n) => Math.max(top, Number.parseInt(n, 10) || 0), 0);
  return String(max + 1);
}
