import type { Invoice } from "@/lib/services/invoices-service";
import type { Estimate } from "@/lib/services/estimates-service";
import type { Transaction } from "@/modules/accounting/domain/models";

export type SalesKind = "INVOICE" | "SALES_RECEIPT" | "RECEIVE_PAYMENT" | "CREDIT_MEMO" | "REFUND" | "ESTIMATE";

export const SALES_KIND_LABEL: Record<SalesKind, string> = {
  INVOICE: "Invoice",
  SALES_RECEIPT: "Sales receipt",
  RECEIVE_PAYMENT: "Payment",
  CREDIT_MEMO: "Credit memo",
  REFUND: "Refund",
  ESTIMATE: "Estimate"
};

export type SalesRow = {
  id: string;
  kind: SalesKind;
  date: string;
  customer: string;
  number: string;
  /** Money back to the customer (a credit memo or a refund) is negative. */
  amount: number;
  status: string;
  /** The posted transaction behind the row, when it opens in a form. */
  transactionId?: string;
  memo?: string;
  /** Invoices and estimates open from their own record, not from a posted transaction. */
  recordId?: string;
  /** An invoice's delivery choice, for the Delivery method filter. */
  delivery?: string;
};

const OTHER_KINDS = new Set<string>(["SALES_RECEIPT", "RECEIVE_PAYMENT", "CREDIT_MEMO", "REFUND"]);

/** Every sale, payment and credit, newest first. Invoices come from their own records; the rest from the books. */
export function salesRows(invoices: Invoice[], transactions: Transaction[], customerNames: ReadonlyMap<string, string>, today: string, estimates: Estimate[] = []): SalesRow[] {
  const applied = new Set(invoices.flatMap((invoice) => invoice.payments.map((payment) => payment.transactionId)));
  const fromInvoices: SalesRow[] = invoices.map((invoice) => ({
    id: invoice.id,
    kind: "INVOICE",
    date: invoice.invoiceDate,
    customer: customerNames.get(invoice.customerId) ?? "Unknown customer",
    number: invoice.invoiceNumber ?? "",
    amount: invoice.amount,
    memo: invoice.memo,
    recordId: invoice.id,
    delivery: invoice.details?.delivery,
    status: invoice.status === "DRAFT" ? "Draft" : invoice.openBalance <= 0 ? "Paid" : invoice.dueDate < today ? "Overdue" : "Unpaid"
  }));
  const fromBooks: SalesRow[] = transactions
    .filter((txn) => OTHER_KINDS.has(txn.type) && (txn.status === "POSTED" || txn.status === "VOIDED"))
    .map((txn) => {
      const kind = txn.type as SalesKind;
      const cents = txn.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + Math.round(p.amount * 100), 0);
      const status = txn.status === "VOIDED" ? "Voided" : kind === "RECEIVE_PAYMENT" ? (applied.has(txn.id) ? "Closed" : "Unapplied") : kind === "CREDIT_MEMO" ? "Credit" : "Paid";
      return {
        id: txn.id,
        kind,
        date: txn.transactionDate,
        customer: txn.payee ?? "",
        number: txn.details?.number ?? txn.referenceNumber ?? "",
        amount: (kind === "CREDIT_MEMO" || kind === "REFUND" ? -cents : cents) / 100,
        status,
        transactionId: txn.id,
        memo: txn.memo
      };
    });
  const fromEstimates: SalesRow[] = estimates.map((estimate) => ({
    id: estimate.id,
    kind: "ESTIMATE",
    date: estimate.estimateDate,
    customer: customerNames.get(estimate.customerId) ?? "Unknown customer",
    number: estimate.estimateNumber ?? "",
    amount: estimate.amount,
    status: estimate.status === "OPEN" ? "Pending" : estimate.status === "ACCEPTED" ? "Accepted" : "Declined",
    memo: estimate.memo,
    recordId: estimate.id
  }));
  return [...fromInvoices, ...fromBooks, ...fromEstimates].sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number, "en", { numeric: true }));
}

export type SaleStatus = "all" | "open" | "overdue" | "paid";

/** Which rows each status shows: open is unpaid invoices and credits; paid is money received. */
export function matchesStatus(row: SalesRow, status: SaleStatus): boolean {
  if (status === "all") return true;
  if (status === "overdue") return row.kind === "INVOICE" && row.status === "Overdue";
  if (status === "open") return (row.kind === "INVOICE" && (row.status === "Unpaid" || row.status === "Overdue")) || (row.kind === "CREDIT_MEMO" && row.status === "Credit");
  return row.kind === "SALES_RECEIPT" || row.kind === "RECEIVE_PAYMENT" || (row.kind === "INVOICE" && row.status === "Paid");
}

/** The date range a "date" URL value or menu choice stands for (d-30, today, this-month ...); null is every date. */
export function dateRangeFor(code: string, today: string): { from: string; to: string } | null {
  const [year, month, day] = today.split("-").map(Number);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
  if (code === "all") return null;
  if (code === "today") return { from: today, to: today };
  if (code === "this-month") return { from: iso(utc(year, month - 1, 1)), to: today };
  if (code === "last-month") return { from: iso(utc(year, month - 2, 1)), to: iso(utc(year, month - 1, 0)) };
  if (code === "this-quarter") return { from: iso(utc(year, Math.floor((month - 1) / 3) * 3, 1)), to: today };
  if (code === "this-year") return { from: `${year}-01-01`, to: today };
  if (code === "last-year") return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
  const days = /^d-(\d+)$/.exec(code);
  const back = days ? Number(days[1]) : 30;
  return { from: iso(utc(year, month - 1, day - back + 1)), to: today };
}

export type SalesFilter = { type: SalesKind | "all"; status: SaleStatus; range: { from: string; to: string } | null; customer: string; delivery: string; errors: boolean };

export function filterSales(rows: SalesRow[], filter: SalesFilter): SalesRow[] {
  return rows.filter(
    (row) =>
      (filter.type === "all" || row.kind === filter.type) &&
      matchesStatus(row, filter.status) &&
      (!filter.range || (row.date >= filter.range.from && row.date <= filter.range.to)) &&
      (!filter.customer || row.customer === filter.customer) &&
      (!filter.delivery || row.delivery === filter.delivery) &&
      (!filter.errors || row.status === "Unapplied")
  );
}

/** The four figures above the list: pending estimates, overdue invoices, everything open, and money received lately. */
export function salesSummary(rows: SalesRow[], today: string) {
  const range = dateRangeFor("d-30", today)!;
  const pick = (list: SalesRow[]) => ({ count: list.length, total: Math.round(list.reduce((sum, r) => sum + Math.abs(r.amount) * 100, 0)) / 100 });
  return {
    estimates: pick(rows.filter((r) => r.kind === "ESTIMATE" && r.status === "Pending")),
    overdue: pick(rows.filter((r) => matchesStatus(r, "overdue"))),
    open: pick(rows.filter((r) => matchesStatus(r, "open"))),
    paid: pick(rows.filter((r) => matchesStatus(r, "paid") && r.date >= range.from && r.date <= range.to))
  };
}
