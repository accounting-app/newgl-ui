import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Customer directory for the caller's CURRENTLY ACTIVE company (see
// newgl-api's customers.ts) -- the AR mirror of vendors-service.ts.
// Phase 1.5, Step 6.
export type CustomerTerms = "RECEIPT" | "NET_15" | "NET_30" | "NET_60";
export type CustomerDelivery = "PRINT_LATER" | "SEND_LATER" | "NONE";

// The text fields of QuickBooks' customer panel, all optional. Only `name` is required.
export type CustomerTextFields = {
  companyName?: string;
  email?: string;
  phone?: string;
  title?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  cc?: string;
  bcc?: string;
  mobile?: string;
  fax?: string;
  other?: string;
  website?: string;
  /** Name to print on checks. */
  printName?: string;
  street1?: string;
  street2?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  shippingStreet1?: string;
  shippingStreet2?: string;
  shippingCity?: string;
  shippingState?: string;
  shippingZip?: string;
  shippingCountry?: string;
  notes?: string;
  paymentMethod?: string;
  language?: string;
  taxExemptionDetails?: string;
};

export const CUSTOMER_TEXT_KEYS = [
  "companyName", "email", "phone", "title", "firstName", "middleName", "lastName", "suffix", "cc", "bcc", "mobile", "fax", "other", "website", "printName",
  "street1", "street2", "city", "state", "zip", "country",
  "shippingStreet1", "shippingStreet2", "shippingCity", "shippingState", "shippingZip", "shippingCountry",
  "notes", "paymentMethod", "language", "taxExemptionDetails"
] as const satisfies readonly (keyof CustomerTextFields)[];

export type Customer = CustomerTextFields & {
  id: string;
  name: string;
  /** Billing address as one line, built by the server from the parts. */
  address?: string;
  shippingAddress?: string;
  shippingSameAsBilling: boolean;
  isSubCustomer: boolean;
  parentCustomerId?: string;
  billWithParent: boolean;
  emailMarketingConsent: boolean;
  /** Sales tax is not charged to this customer. */
  taxExempt?: boolean;
  terms?: CustomerTerms;
  deliveryOption?: CustomerDelivery;
  status: "ACTIVE" | "ARCHIVED";
  /** Opening balance (owed by the customer / to the vendor) and its "as of" date; posted to the ledger by the server. */
  openingBalance?: number;
  openingBalanceDate?: string;
  /** Values of the company's custom fields, by field id. */
  customValues?: Record<string, string>;
  createdAt: string;
};

type Nullable<T> = { [K in keyof T]?: T[K] | null };

export type CreateCustomerInput = { name: string } & CustomerTextFields & {
  /** One-line billing address, for callers without the parts (imports, quick add). */
  address?: string;
  shippingSameAsBilling?: boolean;
  isSubCustomer?: boolean;
  parentCustomerId?: string;
  billWithParent?: boolean;
  taxExempt?: boolean;
  emailMarketingConsent?: boolean;
  terms?: CustomerTerms;
  deliveryOption?: CustomerDelivery;
  openingBalance?: number;
  openingBalanceDate?: string;
  customValues?: Record<string, string>;
};

/** Sending null clears a field; leaving it out keeps it as it is. */
export type UpdateCustomerInput = Nullable<Omit<CreateCustomerInput, "name" | "shippingSameAsBilling" | "isSubCustomer" | "billWithParent" | "emailMarketingConsent" | "taxExempt" | "customValues">> & {
  name?: string;
  shippingSameAsBilling?: boolean;
  isSubCustomer?: boolean;
  billWithParent?: boolean;
  taxExempt?: boolean;
  emailMarketingConsent?: boolean;
  /** A value set to an empty string is removed. */
  customValues?: Record<string, string>;
  status?: "ACTIVE" | "ARCHIVED";
};

export type MergeCustomersResult = { customer: Customer; moved: { transactions: number; invoices: number; estimates: number; receipts: number } };

/** Moves every transaction, invoice, estimate, receipt, note and task of `customerId` to `intoCustomerId`, then deletes `customerId`. */
export function mergeCustomers(customerId: string, intoCustomerId: string): Promise<MergeCustomersResult> {
  return request<MergeCustomersResult>(BASE_API_URL, `/customers/${customerId}/merge`, { method: "POST", body: JSON.stringify({ intoCustomerId }) });
}

export function listCustomers(): Promise<Customer[]> {
  return request<Customer[]>(BASE_API_URL, "/customers");
}

export function createCustomer(input: CreateCustomerInput): Promise<Customer> {
  return request<Customer>(BASE_API_URL, "/customers", { method: "POST", body: JSON.stringify(input) });
}

export function updateCustomer(customerId: string, patch: UpdateCustomerInput): Promise<Customer> {
  return request<Customer>(BASE_API_URL, `/customers/${customerId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function deleteCustomer(customerId: string): Promise<void> {
  await request(BASE_API_URL, `/customers/${customerId}`, { method: "DELETE" });
}
