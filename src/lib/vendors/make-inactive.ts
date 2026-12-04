import { requestConfirmation } from "@/components/ui/confirm-dialog";

/**
 * QuickBooks asks before a vendor with an open balance is made inactive ("... will cause an adjusting
 * transaction to be created. Is this OK?"). Pass the names of the vendors that have a balance; with none
 * there is nothing to ask. Resolves true when it is fine to go on.
 */
export async function confirmMakeInactive(namesWithBalance: string[], kind: "vendor" | "customer" = "vendor"): Promise<boolean> {
  if (namesWithBalance.length === 0) return true;
  const message =
    namesWithBalance.length === 1
      ? `${namesWithBalance[0]} has an open balance. Making this ${kind} inactive will cause an adjusting transaction to be created.\n\nIs this OK?`
      : `${namesWithBalance.length} of the selected ${kind}s have an open balance. Making them inactive will cause adjusting transactions to be created.\n\nIs this OK?`;
  return requestConfirmation({ warning: true, title: "Make inactive", message, confirmLabel: "Yes, make inactive", cancelLabel: "Cancel" });
}
