"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PanelLeftClose } from "lucide-react";
import { SlideSidebar } from "@/components/layout/slide-sidebar";

// QuickBooks also lists "Custom reports" here. It is hidden until reports can be saved.
const ITEMS = [{ href: "/reports", label: "Standard reports" }];

// QuickBooks' "Reports & analytics" sub menu, shown on the report lists. It uses the same sliding
// menu as All apps, and starts open, as in QuickBooks.
export function ReportsShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  return (
    <SlideSidebar
      storageKey="newgl:reports-submenu-open"
      defaultOpen
      widthClass="w-60"
      contentClassName="bg-[var(--color-container-background-primary)] p-6"
      sidebar={(collapse) => (
        <aside className="flex h-full w-60 flex-col overflow-y-auto border-r border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-2 py-4">
          <div className="mb-3 flex items-center justify-between px-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-global)]">Reports &amp; analytics</h2>
            <button
              type="button"
              onClick={collapse}
              aria-label="Hide sub menu"
              title="Hide sub menu"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <nav className="flex flex-col gap-1">
            {ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3 py-2.5 text-sm ${
                    active
                      ? "bg-[var(--color-action-passive-subtle-active)] font-semibold text-[var(--color-text-global)]"
                      : "text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>
      )}
    >
      {children}
    </SlideSidebar>
  );
}
