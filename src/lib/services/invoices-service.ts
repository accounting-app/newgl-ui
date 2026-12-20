import { BASE_API_URL } from "@/configuration";
import type { DocumentLine } from "@/lib/accounting/document-lines";
import { request } from "@/lib/services/http-service-container";

// Invoices for the caller's CURRENTLY ACTIVE company (see newgl-api's
// invoices.ts) -- the AR mirror of bills-service.ts. Phase 1.5, Step 7.
export type InvoiceStatus = "DRAFT" | "OPEN" | "PAID" | "VOID";

/** The extras QuickBooks' invoice form keeps beside the amounts. */
export type InvoiceDetails = {
  terms?: string;
  paymentInstructions?: string;
  /** The memo that shows on the customer's statement but not on the invoice. */
  statementMemo?: string;
  shipTo?: string;
  delivery?: "NONE" | "PRINT_LATER" | "SEND_LATER";
  template?: "standard" | "modern";
  /** Percent of the subtotal, or a fixed amount, taken off the total. */
  discount?: InvoiceAdjustment;
  shippingFee?: number;
  /** A deposit asked for up front. It does not change the total. */
  deposit?: InvoiceAdjustment;
  /** The late fee the invoice states (kept on the invoice; nothing charges it automatically). */
  lateFee?: InvoiceAdjustment;
};

export type InvoiceAdjustment = { type: "PERCENT" | "AMOUNT"; value: number };

export type Invoice = {
  id: string;
  lines?: DocumentLine[];
  taxRate?: number;
  taxAmount?: number;
  customerId: string;
  productServiceId?: string;
  invoiceNumber?: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  memo?: string;
  details?: InvoiceDetails;
  status: InvoiceStatus;
  postedTransactionId?: string;
  paymentTransactionId?: string;
  createdAt: string;
  /** What is still owed, and the payments (or credits) applied so far. */
  openBalance: number;
  paidAmount: number;
  payments: { transactionId: string; amount: number; reference?: string }[];
};

export type CreateInvoiceInput = {
  customerId: string;
  productServiceId?: string;
  invoiceNumber?: string;
  invoiceDate: string;
  dueDate: string;
  /** Left out when `lines` are given. */
  amount?: number;
  lines?: DocumentLine[];
  taxRate?: number;
  memo?: string;
  details?: InvoiceDetails;
};

export type UpdateInvoiceInput = Partial<CreateInvoiceInput>;

export type PayInvoiceInput = {
  depositAccountId: string;
  paymentDate?: string;
  /** Left out, the whole open balance is paid. */
  amount?: number;
};

export function listInvoices(): Promise<Invoice[]> {
  return request<Invoice[]>(BASE_API_URL, "/invoices");
}

export function createInvoice(input: CreateInvoiceInput): Promise<Invoice> {
  return request<Invoice>(BASE_API_URL, "/invoices", { method: "POST", body: JSON.stringify(input) });
}

export function updateInvoice(invoiceId: string, patch: UpdateInvoiceInput): Promise<Invoice> {
  return request<Invoice>(BASE_API_URL, `/invoices/${invoiceId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function payInvoice(invoiceId: string, input: PayInvoiceInput): Promise<Invoice> {
  return request<Invoice>(BASE_API_URL, `/invoices/${invoiceId}/pay`, { method: "POST", body: JSON.stringify(input) });
}

/** Applies money from an existing payment (or unapplied credit) to this invoice. Posts nothing. */
export function applyInvoicePayment(invoiceId: string, input: { paymentTransactionId: string; amount: number; reference?: string }): Promise<Invoice> {
  return request<Invoice>(BASE_API_URL, `/invoices/${invoiceId}/apply`, { method: "POST", body: JSON.stringify(input) });
}

export async function deleteInvoice(invoiceId: string): Promise<void> {
  await request(BASE_API_URL, `/invoices/${invoiceId}`, { method: "DELETE" });
}

/** Voids an invoice: it stays on file, its ledger entry is voided, and stock goes back. Not allowed once it has payments. */
export function voidInvoice(invoiceId: string): Promise<Invoice> {
  return request<Invoice>(BASE_API_URL, `/invoices/${invoiceId}/void`, { method: "POST" });
}
