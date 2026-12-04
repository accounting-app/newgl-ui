"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Palette, PanelLeftClose } from "lucide-react";
import { SlideSidebar } from "@/components/layout/slide-sidebar";
import { SETTINGS_GROUPS } from "@/constants/apps";

const IS_DEV = process.env.NODE_ENV === "development";

type SettingsLayoutProps = Readonly<{
  children: ReactNode;
}>;

// AI, Billing, Organization -- account/preferences/user settings, as
// distinct from the books themselves (Chart of Accounts/Bank Rules/Ledger
// live under /all-apps now, not here). Sourced from SETTINGS_GROUPS in
// src/constants/apps.ts.
export default function SettingsLayout({ children }: SettingsLayoutProps) {
  const pathname = usePathname();

  return (
    <SlideSidebar
      storageKey="newgl:settings-submenu-open"
      defaultOpen
      widthClass="w-64"
      contentClassName="bg-[var(--color-container-background-accent)] p-5"
      sidebar={(collapse) => (
      <aside className="flex h-full w-64 shrink-0 flex-col overflow-y-auto border-r border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-4 py-8">
        <div className="mb-6 flex items-center justify-between px-2">
          <h1 className="text-xl font-semibold text-[var(--color-text-global)]">Settings</h1>
          <button
            type="button"
            onClick={collapse}
            aria-label="Hide sub menu"
            title="Hide sub menu"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <nav className="flex flex-col gap-6">
          {SETTINGS_GROUPS.map((group) => (
            <div key={group.id}>
              <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
                        active
                          ? "bg-[var(--color-action-passive-subtle-active)] text-[var(--color-text-global)]"
                          : "text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
                      }`}
                    >
                      <Icon className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          {IS_DEV ? (
            <div>
              <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">
                Developer
              </p>
              <div className="flex flex-col gap-0.5">
                <Link
                  href="/dev/ui-kit"
                  aria-current={pathname.startsWith("/dev/ui-kit") ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
                    pathname.startsWith("/dev/ui-kit")
                      ? "bg-[var(--color-action-passive-subtle-active)] text-[var(--color-text-global)]"
                      : "text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
                  }`}
                >
                  <Palette className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                  Design system
                </Link>
              </div>
            </div>
          ) : null}
        </nav>
      </aside>
      )}
    >
      {children}
    </SlideSidebar>
  );
}
