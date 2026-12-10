import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

export type LinkedBankAccount = { id: string; name: string; mask?: string; type: string; ledgerAccountId?: string; balance?: number; balanceAt?: string };
export type BankLink = { id: string; institution: string; needsAttention: boolean; accounts: LinkedBankAccount[] };
export type BankFeedStatus = { configured: boolean; links: BankLink[] };
export type BankFeedLine = { id: string; accountId: string; date: string; description: string; payee?: string; spent?: number; received?: number };

export const getBankFeedStatus = () => request<BankFeedStatus>(BASE_API_URL, "/bank-feeds/status");
export const createBankLinkToken = () => request<{ linkToken: string }>(BASE_API_URL, "/bank-feeds/link-token", { method: "POST" });
export const exchangeBankPublicToken = (publicToken: string) =>
  request<{ linkId: string; institution: string }>(BASE_API_URL, "/bank-feeds/exchange", { method: "POST", body: JSON.stringify({ publicToken }) });
export const mapBankAccount = (linkedAccountId: string, ledgerAccountId: string | null) =>
  request<{ ok: true }>(BASE_API_URL, `/bank-feeds/accounts/${linkedAccountId}`, { method: "PUT", body: JSON.stringify({ ledgerAccountId }) });
export const syncBankFeeds = () => request<{ added: number; removed: number; problems: string[] }>(BASE_API_URL, "/bank-feeds/sync", { method: "POST" });
export const getBankFeedLines = () => request<BankFeedLine[]>(BASE_API_URL, "/bank-feeds/lines");
export const acknowledgeBankFeedLines = (ids: string[]) => request<{ acknowledged: number }>(BASE_API_URL, "/bank-feeds/lines/ack", { method: "POST", body: JSON.stringify({ ids }) });
export const removeBankLink = (linkId: string) => request<{ removed: true }>(BASE_API_URL, `/bank-feeds/links/${linkId}`, { method: "DELETE" });
