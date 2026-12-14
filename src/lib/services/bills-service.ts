import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Bills for the caller's CURRENTLY ACTIVE company (see newgl-api's
// bills.ts). Phase 1.5, Step 3 -- the first Expenses & Bills domain that
// also posts real beancount transactions: creating a bill posts Dr
// Expense / Cr Accounts Payable immediately, paying it posts Dr Accounts
// Payable / Cr Cash-or-Bank.
export type BillStatus = "DRAFT" | "OPEN" | "PAID";

export type Bill = {
  id: string;
  vendorId: string;
  billNumber?: string;
  billDate: string;
  dueDate: string;
  amount: number;
  /** Sales tax included in the amount. */
  taxAmount?: number;
  categoryAccountId: string;
  memo?: string;
  className?: string;
  location?: string;
  status: BillStatus;
  postedTransactionId?: string;
  paymentTransactionId?: string;
  createdAt: string;
  /** What is still owed, and the payments (or credits) applied so far. */
  openBalance: number;
  paidAmount: number;
  payments: { transactionId: string; amount: number; reference?: string }[];
};

export type CreateBillInput = {
  vendorId: string;
  billNumber?: string;
  billDate: string;
  dueDate: string;
  amount: number;
  taxAmount?: number;
  categoryAccountId: string;
  memo?: string;
  className?: string;
  location?: string;
};

export type UpdateBillInput = Partial<CreateBillInput>;

export type PayBillInput = {
  paymentAccountId: string;
  paymentDate?: string;
  /** Left out, the whole open balance is paid. */
  amount?: number;
  /** The check number. */
  referenceNumber?: string;
  /** The check waits on the Print checks page. */
  printLater?: boolean;
};

export function listBills(): Promise<Bill[]> {
  return request<Bill[]>(BASE_API_URL, "/bills");
}

export function createBill(input: CreateBillInput): Promise<Bill> {
  return request<Bill>(BASE_API_URL, "/bills", { method: "POST", body: JSON.stringify(input) });
}

export function updateBill(billId: string, patch: UpdateBillInput): Promise<Bill> {
  return request<Bill>(BASE_API_URL, `/bills/${billId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function payBill(billId: string, input: PayBillInput): Promise<Bill> {
  return request<Bill>(BASE_API_URL, `/bills/${billId}/pay`, { method: "POST", body: JSON.stringify(input) });
}

/** Applies money from an existing payment (or unapplied credit) to this bill. Posts nothing. */
export function applyBillPayment(billId: string, input: { paymentTransactionId: string; amount: number; reference?: string }): Promise<Bill> {
  return request<Bill>(BASE_API_URL, `/bills/${billId}/apply`, { method: "POST", body: JSON.stringify(input) });
}

export async function deleteBill(billId: string): Promise<void> {
  await request(BASE_API_URL, `/bills/${billId}`, { method: "DELETE" });
}
