import type { ReactNode } from "react";
import { AllAppsShell } from "@/components/layout/all-apps-shell";

type VendorDetailLayoutProps = Readonly<{
  children: ReactNode;
}>;

// The vendor detail keeps QuickBooks' own URL (/vendordetail?nameId=...) but sits in the
// Expenses & Bills sub menu with Vendors highlighted, with the same slide-open toggle.
export default function VendorDetailLayout({ children }: VendorDetailLayoutProps) {
  return <AllAppsShell activePath="/all-apps/expenses-bills/vendors">{children}</AllAppsShell>;
}
