"use client";

import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { NO_APPROVAL, approve, type ApprovalSettings, type ApprovalState } from "@/lib/bills/approvals";

/** Bill and payment approval, kept per company in this browser: which steps are on, and what has been approved. */
export function useBillApprovals() {
  const { activeCompany } = useCompany();
  const key = (domain: string) => (activeCompany ? companyScopedKey(activeCompany.name, domain) : `newgl:phase1:pending:${domain}`);
  const [settings, setSettings] = usePersistedJSON<ApprovalSettings>(key("bill-approval-settings"), NO_APPROVAL);
  const [state, setState] = usePersistedJSON<ApprovalState>(key("bill-approvals"), {});
  return {
    settings,
    state,
    setStep: (step: keyof ApprovalSettings, on: boolean) => setSettings((current) => ({ ...current, [step]: on })),
    approve: (billId: string, step: "bill" | "payment") => setState((current) => approve(current, billId, step))
  };
}
