import type { ReactNode } from "react";
import { SideNav } from "@/components/layout/side-nav";
import { TopHeader } from "@/components/layout/top-header";

type AppShellProps = Readonly<{
  children: ReactNode;
}>;

export function AppShell({ children }: AppShellProps) {
  return (
    // QBO's frame: a full-width header, then the rail and the page under it.
    <div className="flex h-screen flex-col bg-[var(--color-container-background-primary)]">
      <TopHeader />
      <div className="flex min-h-0 flex-1">
        <SideNav />
        <div className="min-w-0 flex-1 overflow-auto bg-[var(--color-container-background-primary)]">{children}</div>
      </div>
    </div>
  );
}
