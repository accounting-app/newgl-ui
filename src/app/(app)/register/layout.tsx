import type { ReactNode } from "react";
import { AllAppsShell } from "@/components/layout/all-apps-shell";

type RegisterLayoutProps = Readonly<{
  children: ReactNode;
}>;

// The bank register belongs to Accounting: same sub menu and slide-open toggle, with Chart of Accounts highlighted.
export default function RegisterLayout({ children }: RegisterLayoutProps) {
  return <AllAppsShell activePath="/all-apps/chart-of-accounts">{children}</AllAppsShell>;
}
