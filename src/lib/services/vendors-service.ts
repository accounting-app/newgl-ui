import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Vendor directory for the caller's CURRENTLY ACTIVE company (see
// newgl-api's vendors.ts). Phase 1.5, Step 1 -- replaces the Phase-1
// localStorage stand-in for this one domain; Bills/Mileage/Receipts stay
// local until their own steps.
export type VendorTerms = "RECEIPT" | "NET_15" | "NET_30" | "NET_60";

// The text fields of QuickBooks' vendor panel, all optional. Only `name` is required.
export type VendorTextFields = {
  companyName?: string;
  email?: string;
  phone?: string;
  taxId?: string;
  defaultExpenseAccountId?: string;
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
  notes?: string;
  accountNo?: string;
};

export const VENDOR_TEXT_KEYS = [
  "companyName", "email", "phone", "taxId", "defaultExpenseAccountId", "title", "firstName", "middleName", "lastName", "suffix",
  "cc", "bcc", "mobile", "fax", "other", "website", "printName", "street1", "street2", "city", "state", "zip", "country", "notes", "accountNo"
] as const satisfies readonly (keyof VendorTextFields)[];

export type Vendor = VendorTextFields & {
  id: string;
  name: string;
  /** One line built by the server from the street / city / state / zip / country parts. */
  address?: string;
  terms?: VendorTerms;
  /** Bill Pay: the last four digits of the bank account; the whole number is never stored. */
  achAccountLast4?: string;
  achRouting?: string;
  is1099Contractor: boolean;
  /** Whether this contractor's W-9 has actually been collected -- matches QBO's own "W-9 status" column on the 1099s screen. */
  w9Received: boolean;
  status: "ACTIVE" | "ARCHIVED";
  /** Opening balance (owed by the customer / to the vendor) and its "as of" date; posted to the ledger by the server. */
  openingBalance?: number;
  openingBalanceDate?: string;
  /** Values of the company's custom fields, by field id. */
  customValues?: Record<string, string>;
  createdAt: string;
};

export type CreateVendorInput = VendorTextFields & {
  name: string;
  address?: string;
  terms?: VendorTerms;
  achRouting?: string;
  /** Write-only: the full number (5-17 digits); the server keeps only its last four digits. */
  achAccountNumber?: string;
  is1099Contractor?: boolean;
  w9Received?: boolean;
  openingBalance?: number;
  openingBalanceDate?: string;
  customValues?: Record<string, string>;
};

/** A field set to null is cleared; a field left out is kept. */
export type UpdateVendorInput = {
  [K in keyof Omit<CreateVendorInput, "name" | "customValues">]?: CreateVendorInput[K] | null;
} & { name?: string; customValues?: Record<string, string>; status?: "ACTIVE" | "ARCHIVED" };

export function listVendors(): Promise<Vendor[]> {
  return request<Vendor[]>(BASE_API_URL, "/vendors");
}

export function createVendor(input: CreateVendorInput): Promise<Vendor> {
  return request<Vendor>(BASE_API_URL, "/vendors", { method: "POST", body: JSON.stringify(input) });
}

export function updateVendor(vendorId: string, patch: UpdateVendorInput): Promise<Vendor> {
  return request<Vendor>(BASE_API_URL, `/vendors/${vendorId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function deleteVendor(vendorId: string): Promise<void> {
  await request(BASE_API_URL, `/vendors/${vendorId}`, { method: "DELETE" });
}

export type MergeVendorsResult = { vendor: Vendor; moved: { transactions: number; bills: number; receipts: number } };

/** Moves every transaction, bill and receipt of `vendorId` to `intoVendorId`, then deletes `vendorId`. */
export function mergeVendors(vendorId: string, intoVendorId: string): Promise<MergeVendorsResult> {
  return request<MergeVendorsResult>(BASE_API_URL, `/vendors/${vendorId}/merge`, { method: "POST", body: JSON.stringify({ intoVendorId }) });
}
