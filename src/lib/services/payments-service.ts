import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

export type PaymentStatus = { platformConfigured: boolean; connected: boolean; chargesEnabled: boolean; payoutsEnabled: boolean; detailsSubmitted: boolean };
export type Payout = { id: string; amount: number; currency: string; status: string; arrivalDate: string; createdAt: string };
export type PayoutsResponse = { payouts: Payout[]; balance: { available: number; pending: number; currency: string } };
export type SetupAddress = { line1: string; city: string; state: string; postalCode: string };
export type PaymentSetupProfile = {
  legalName: string;
  dba?: string;
  businessType: "sole_proprietorship" | "partnership" | "llc" | "corporation" | "non_profit";
  industry?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: SetupAddress;
  owner?: { firstName: string; lastName: string; dob?: string; ssnLast4?: string; phone?: string; address?: SetupAddress };
};
export type PaymentLink = { url: string; amount: number; reused: boolean };

export const getPaymentStatus = () => request<PaymentStatus>(BASE_API_URL, "/payments/status");
/** The Stripe onboarding address to send the user to. */
export const startPaymentSetup = (profile?: PaymentSetupProfile) =>
  request<{ url: string }>(BASE_API_URL, "/payments/connect", { method: "POST", ...(profile ? { body: JSON.stringify({ profile }) } : {}) });
export const getPayouts = () => request<PayoutsResponse>(BASE_API_URL, "/payments/payouts");
export const createPaymentLink = (invoiceId: string) => request<PaymentLink>(BASE_API_URL, `/invoices/${invoiceId}/payment-link`, { method: "POST" });
