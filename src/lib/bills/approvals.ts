export type ApprovalSettings = { billApproval: boolean; paymentApproval: boolean };
export type ApprovalState = Record<string, { bill?: boolean; payment?: boolean }>;

export const NO_APPROVAL: ApprovalSettings = { billApproval: false, paymentApproval: false };

/** The next approval a bill is waiting for, or null when it may be paid. Bill approval comes before payment approval. */
export function waitingFor(settings: ApprovalSettings, state: ApprovalState, billId: string): "bill" | "payment" | null {
  if (settings.billApproval && !state[billId]?.bill) return "bill";
  if (settings.paymentApproval && !state[billId]?.payment) return "payment";
  return null;
}

export function approvalLabel(settings: ApprovalSettings, state: ApprovalState, billId: string): string {
  if (!settings.billApproval && !settings.paymentApproval) return "";
  const next = waitingFor(settings, state, billId);
  return next === "bill" ? "Needs bill approval" : next === "payment" ? "Needs payment approval" : "Approved";
}

export function pendingCount(settings: ApprovalSettings, state: ApprovalState, billIds: string[], step: "bill" | "payment"): number {
  return billIds.filter((id) => (step === "bill" ? settings.billApproval && !state[id]?.bill : settings.paymentApproval && Boolean(!state[id]?.payment) && (!settings.billApproval || state[id]?.bill))).length;
}

export function approve(state: ApprovalState, billId: string, step: "bill" | "payment"): ApprovalState {
  return { ...state, [billId]: { ...state[billId], [step]: true } };
}
