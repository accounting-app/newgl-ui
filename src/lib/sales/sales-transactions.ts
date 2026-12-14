import type { Invoice } from "@/lib/services/invoices-service";
import type { Transaction } from "@/modules/accounting/domain/models";

export type SalesKind = "INVOICE" | "SALES_RECEIPT" | "RECEIVE_PAYMENT" | "CREDIT_MEMO" | "REFUND";

export const SALES_KIND_LABEL: Record<SalesKind, string> = {
  INVOICE: "Invoice",
  SALES_RECEIPT: "Sales receipt",
  RECEIVE_PAYMENT: "Payment",
  CREDIT_MEMO: "Credit memo",
  REFUND: "Refund"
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
};

const OTHER_KINDS = new Set<string>(["SALES_RECEIPT", "RECEIVE_PAYMENT", "CREDIT_MEMO", "REFUND"]);

/** Every sale, payment and credit, newest first. Invoices come from their own records; the rest from the books. */
export function salesRows(invoices: Invoice[], transactions: Transaction[], customerNames: ReadonlyMap<string, string>, today: string): SalesRow[] {
  const applied = new Set(invoices.flatMap((invoice) => invoice.payments.map((payment) => payment.transactionId)));
  const fromInvoices: SalesRow[] = invoices.map((invoice) => ({
    id: invoice.id,
    kind: "INVOICE",
    date: invoice.invoiceDate,
    customer: customerNames.get(invoice.customerId) ?? "Unknown customer",
    number: invoice.invoiceNumber ?? "",
    amount: invoice.amount,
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
        transactionId: txn.id
      };
    });
  return [...fromInvoices, ...fromBooks].sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number, "en", { numeric: true }));
}
