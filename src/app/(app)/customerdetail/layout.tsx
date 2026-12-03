import type { ReactNode } from "react";
import { AllAppsShell } from "@/components/layout/all-apps-shell";

type CustomerDetailLayoutProps = Readonly<{
  children: ReactNode;
}>;

// The customer detail keeps QuickBooks' own URL (/customerdetail?nameId=...) but sits in the Customer Hub sub menu with Customers highlighted, with the same slide-open toggle.
export default function CustomerDetailLayout({ children }: CustomerDetailLayoutProps) {
  return <AllAppsShell activePath="/all-apps/customer-hub/customers">{children}</AllAppsShell>;
}
