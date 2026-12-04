import type { ReactNode } from "react";
import { AllAppsShell } from "@/components/layout/all-apps-shell";

type AllAppsLayoutProps = Readonly<{
  children: ReactNode;
}>;

// The sub menu and its slide animation live in AllAppsShell so other pages can share them.
export default function AllAppsLayout({ children }: AllAppsLayoutProps) {
  return <AllAppsShell>{children}</AllAppsShell>;
}
