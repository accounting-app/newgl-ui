"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ComponentType } from "react";
import { BookOpen, Building2, Upload } from "lucide-react";
import { DashboardMetrics } from "@/components/home/dashboard-metrics";
import { ALL_APPS_CATEGORIES } from "@/constants/apps";
import type { AppNavItem } from "@/constants/apps";
import { createClient } from "@/lib/supabase/client";

// Modeled after QuickBooks Online's dashboard top nav (a horizontal row of
// product-area pills) -- Reports is its own top-level rail item, added here
// explicitly since it isn't part of the All apps categories at all. There is
// deliberately no Register pill: the register has no entry point of its own
// (it's reached from Bank transactions / Chart of accounts). Everything else
// is one pill per All apps CATEGORY (Accounting,
// Expenses & Bills, ...), not one per individual sub-page -- exploding
// every category's items out flat made this row a dozen-plus pills long
// and impossible to scan. Each category pill goes to its first item, same
// destination clicking the category heading itself in All apps goes to.
const NAV_PILLS: AppNavItem[] = [
  { label: "Reports", href: "/reports", icon: BookOpen },
  ...ALL_APPS_CATEGORIES.filter((category) => !category.locked && category.items.length > 0).map((category) => ({
    label: category.label,
    href: category.items[0].href,
    icon: category.icon
  }))
];

type CreateActionItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

const CREATE_ACTIONS: CreateActionItem[] = [
  // "Add Check" / "New Journal Entry" used to link to the bare /register.
  // Hidden for now -- the register is reached from Bank transactions /
  // Chart of accounts, and where these shortcuts should land is still open.
  { label: "Add an account", href: "/all-apps/chart-of-accounts", icon: Building2 },
  { label: "Bulk paste import", href: "/settings/ledger?bulkPaste=1", icon: Upload }
];

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function displayNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? email;
  const firstSegment = local.split(/[.\-_+]/)[0] ?? local;
  return firstSegment.charAt(0).toUpperCase() + firstSegment.slice(1);
}

export function HomeGreetingScreen() {
  const [greeting, setGreeting] = useState("Welcome");
  const [displayName, setDisplayName] = useState<string | null>(null);

  useEffect(() => {
    setGreeting(greetingForHour(new Date().getHours()));
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      const user = data.user;
      if (!user) return;
      // Prefer the onboarding wizard's own first_name field (set for every
      // email/password account once onboarding is done); fall back to
      // full_name (what Google OAuth populates automatically, and what
      // pre-onboarding-wizard accounts may already have), then an
      // email-derived guess for anyone with neither.
      const firstNameField = typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name : null;
      const fullName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null;
      const firstName =
        firstNameField || (fullName ? fullName.split(" ")[0] : null) || (user.email ? displayNameFromEmail(user.email) : null);
      setDisplayName(firstName);
    });
  }, []);

  return (
    <main className="h-full overflow-auto bg-[var(--color-container-background-primary)] px-10 py-5">
      <h1 className="mb-5 text-center text-[28px] font-semibold leading-9 text-[var(--color-text-global)]">
        {greeting}
        {displayName ? `, ${displayName}` : ""}!
      </h1>

      <nav aria-label="Quick sections" className="mb-7 flex flex-wrap items-center justify-center gap-3">
        {NAV_PILLS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href + item.label}
              href={item.href}
              className="flex h-11 items-center gap-2 rounded-full border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] pl-2 pr-4 text-sm font-semibold text-[var(--color-text-global)] transition-colors hover:bg-[var(--color-action-passive-subtle-hover)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-container-background-accent)] text-[var(--color-link-action)]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <p className="text-base font-medium text-[var(--color-text-global)]">Create actions</p>
        <div className="flex flex-wrap items-center gap-2">
          {CREATE_ACTIONS.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className="flex h-8 items-center rounded-full border border-[var(--color-field-border)] bg-[var(--color-container-background-primary)] px-3.5 text-[13px] font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <DashboardMetrics />
    </main>
  );
}
