"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { QuickBookmarkButton } from "@/components/bookmarks/quick-bookmark-button";
import { CompanyPicker } from "@/components/layout/company-picker";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";

// Every page under (app) is authenticated now (Frontend Phase F1) -- this
// used to show a hardcoded placeholder name with no way to sign out, a
// leftover from before real auth existed. Shows the actual signed-in email
// and opens a dropdown with sign-out on click -- the only sign-out entry
// point in the app.
export function TopHeader() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isUserLoading, setIsUserLoading] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => setUserEmail(data.user?.email ?? null))
      .finally(() => setIsUserLoading(false));
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsMenuOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  async function handleSignOut() {
    setIsSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    // Full navigation (not just router.replace) so every client-side cache
    // -- TenantProvider's tenant, react state, etc. -- gets torn down along
    // with the session; middleware.ts then bounces straight back to /login
    // if anything under (app) is hit again.
    window.location.href = "/login";
  }

  const avatarLetter = (userEmail ?? "U").trim().charAt(0).toUpperCase();

  return (
    <header className="top-header relative z-40 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] pr-4">
      <div className="flex h-full min-w-0 items-center gap-2">
        <Link href="/" className="flex h-full w-[72px] shrink-0 items-center justify-center border-r border-[var(--color-divider-tertiary)]" aria-label="Go to home">
          <Image src="/logo.svg" alt="newgl logo" width={26} height={26} priority />
        </Link>
        <CompanyPicker />
      </div>
      <div className="flex items-center gap-3">
      <QuickBookmarkButton />
      <ThemeToggle />
      <div className="relative" ref={menuRef}>
        {isUserLoading ? (
          // Same footprint as the real trigger button below (avatar circle
          // + name, same padding) so nothing in the header shifts once the
          // signed-in user loads -- not a button yet, since there's no
          // known user to open a menu for.
          <div className="flex items-center gap-3 rounded-full py-1 pl-1 pr-2">
            <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
            <Skeleton className="h-4 w-32 rounded" />
          </div>
        ) : (
          <button
            ref={triggerRef}
            type="button"
            className="flex items-center gap-3 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-[var(--color-action-passive-subtle-hover)]"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((current) => !current)}
          >
            <div
              aria-hidden="true"
              className="avatar-circle flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-avatar-background)] text-xs font-semibold text-white"
            >
              {avatarLetter}
            </div>
            <span className="text-sm font-medium text-[var(--color-text-global)]">{userEmail ?? "\u00A0"}</span>
          </button>
        )}

        {isMenuOpen ? (
          <div
            role="menu"
            className="absolute right-0 top-full z-10 mt-2 w-48 overflow-hidden rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              disabled={isSigningOut}
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--color-text-global)] transition-colors hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-50"
            >
              <LogOut className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
              {isSigningOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        ) : null}
      </div>
      </div>
    </header>
  );
}
