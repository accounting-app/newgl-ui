import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

export type EmailKind = "INVOICE" | "ESTIMATE" | "SALES_RECEIPT" | "STATEMENT" | "PAYMENT_RECEIPT" | "REPORT" | "OTHER";
export type EmailSettings = { fromName: string; replyTo: string; signature: string };
export type EmailStatus = { configured: boolean; fromAddress: string | null };
export type SendEmailInput = { kind: EmailKind; relatedId?: string; to: string[]; cc?: string[]; subject: string; message: string; html?: string };

export const getEmailStatus = () => request<EmailStatus>(BASE_API_URL, "/email/status");
export const getEmailSettings = () => request<EmailSettings>(BASE_API_URL, "/email/settings");
export const saveEmailSettings = (settings: EmailSettings) => request<EmailSettings>(BASE_API_URL, "/email/settings", { method: "PUT", body: JSON.stringify(settings) });
export const sendEmail = (input: SendEmailInput) => request<{ sent: true; to: string[] }>(BASE_API_URL, "/email/send", { method: "POST", body: JSON.stringify(input) });

/** "a@x.com, b@y.com; c@z.com" -> the three addresses; blanks dropped. */
export function splitAddresses(value: string): string[] {
  return value.split(/[,;\s]+/).map((a) => a.trim()).filter(Boolean);
}
export const isEmailAddress = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
