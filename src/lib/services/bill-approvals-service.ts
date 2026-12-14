import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";
import type { ApprovalSettings, ApprovalState } from "@/lib/bills/approvals";

// Bill and payment approval for the active company (newgl-api's bill-approvals.ts). The API refuses to pay
// a bill that is still waiting, and only the owner may approve.
export type BillApprovals = ApprovalSettings & { canApprove: boolean; approved: ApprovalState };

export const getBillApprovals = () => request<BillApprovals>(BASE_API_URL, "/bill-approvals");
export const saveApprovalSettings = (patch: Partial<ApprovalSettings>) => request<BillApprovals>(BASE_API_URL, "/bill-approvals/settings", { method: "PUT", body: JSON.stringify(patch) });
export const approveBill = (billId: string, step: "bill" | "payment") => request<BillApprovals>(BASE_API_URL, `/bill-approvals/${billId}`, { method: "POST", body: JSON.stringify({ step }) });
