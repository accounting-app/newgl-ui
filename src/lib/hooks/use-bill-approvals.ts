"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { NO_APPROVAL, type ApprovalSettings } from "@/lib/bills/approvals";
import { approveBill, getBillApprovals, saveApprovalSettings, type BillApprovals } from "@/lib/services/bill-approvals-service";

const NONE: BillApprovals = { ...NO_APPROVAL, canApprove: false, approved: {} };

/** Bill and payment approval for the active company: which steps are on, and what has been approved. */
export function useBillApprovals() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const [data, setData] = useState<BillApprovals>(NONE);

  useEffect(() => {
    setData(NONE);
    void getBillApprovals().then(setData).catch(() => undefined);
  }, [activeCompany?.name]);

  const apply = (change: Promise<BillApprovals>) =>
    void change.then(setData).catch((err) => toast({ variant: "error", title: "Could not save the approval", description: err instanceof Error ? err.message : undefined }));

  return {
    settings: { billApproval: data.billApproval, paymentApproval: data.paymentApproval },
    state: data.approved,
    setStep: (step: keyof ApprovalSettings, on: boolean) => apply(saveApprovalSettings({ [step]: on })),
    approve: (billId: string, step: "bill" | "payment") => apply(approveBill(billId, step))
  };
}
