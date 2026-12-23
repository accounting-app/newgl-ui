"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, forwardRef, useEffect, useRef, useState } from "react";
import { BookOpen, Ellipsis, Home, Settings2 } from "lucide-react";
import type { ComponentType, FocusEvent, KeyboardEvent, ReactNode } from "react";
import { AppsFlyout, CategoryFlyout } from "@/components/layout/apps-flyout";
import { FlyIn } from "@/components/layout/fly-in";
import { ALL_APPS_CATEGORIES, GEAR_MENU, MORE_APPS_CATEGORIES, PRIMARY_NAV_CATEGORIES, getActiveAppCategoryId } from "@/constants/apps";

// Hover-intent delay before the flyout opens -- long enough that just
// passing over the icon on the way to something else doesn't pop it open.
const HOVER_OPEN_DELAY_MS = 350;

type NavSquareItemProps = {
  label: string;
  icon: ComponentType<{ className?: string }>;
  href: string;
  active?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
};

// forwardRef so SideNav can return keyboard focus to this exact trigger
// when the flyout it opens is dismissed via Escape. Focus/blur on the
// trigger itself is handled by the wrapping div's capture handlers in
// SideNav (focus/blur bubble up as focusin/focusout), so no dedicated
// prop is needed here.
const NavSquareItem = forwardRef<HTMLAnchorElement, NavSquareItemProps>(function NavSquareItem(
  { label, icon: Icon, href, active = false, onMouseEnter, onMouseLeave },
  ref
) {
  return (
    <Link
      ref={ref}
      href={href}
      aria-label={label}
      className="group block h-16 w-full"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-[var(--gbsg-nav-bar-icon-color)]">
        <div className={`side-nav-icon-shell ${active ? "side-nav-icon-shell-active" : ""}`}>
          <Icon className="h-5 w-5" />
        </div>
        <span className={`text-[11px] leading-none text-[var(--gbsg-nav-bar-text-color)] ${active ? "font-bold" : "font-normal"}`}>
          {label}
        </span>
      </div>
    </Link>
  );
});

// A rail item that opens a flyout on hover (after a short intent delay) or
// keyboard focus, closes when the pointer or focus leaves both the item and
// the flyout, and on Escape returns focus to the item.
function FlyoutNavItem({
  label,
  icon,
  href,
  active,
  alignBottom = false,
  children
}: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  href: string;
  active: boolean;
  /** For the icon at the foot of the rail: the flyout grows upward. */
  alignBottom?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const close = () => {
    clear();
    setOpen(false);
  };
  useEffect(() => clear, []);

  return (
    <div
      ref={wrapper}
      className="relative"
      onMouseEnter={() => {
        clear();
        timer.current = setTimeout(() => setOpen(true), HOVER_OPEN_DELAY_MS);
      }}
      onMouseLeave={close}
      onFocusCapture={() => {
        clear();
        setOpen(true);
      }}
      onBlurCapture={(event: FocusEvent) => {
        if (!wrapper.current?.contains(event.relatedTarget as Node)) close();
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        close();
        trigger.current?.focus();
      }}
    >
      <NavSquareItem ref={trigger} label={label} icon={icon} href={href} active={active || open} />
      {open ? <div className={`absolute left-[90%] z-50 ${alignBottom ? "bottom-0" : "top-0"}`}><FlyIn>{children(close)}</FlyIn></div> : null}
    </div>
  );
}

// Active state depends on the query string for one case (Contractors is
// reachable from both Expenses and Team at the same path, told apart only by
// ?jobId=), and useSearchParams needs a Suspense boundary -- so the rail
// renders once without the query (path-only, correct for every other page)
// and re-renders with it as soon as it's available.
export function SideNav() {
  const pathname = usePathname();
  return (
    <Suspense fallback={<SideNavView pathname={pathname} searchParams={null} />}>
      <SideNavWithSearchParams pathname={pathname} />
    </Suspense>
  );
}

function SideNavWithSearchParams({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();
  return <SideNavView pathname={pathname} searchParams={searchParams} />;
}

function SideNavView({ pathname, searchParams }: { pathname: string; searchParams: URLSearchParams | null }) {
  const [isFlyoutOpen, setIsFlyoutOpen] = useState(false);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const allAppsTriggerRef = useRef<HTMLAnchorElement>(null);
  const allAppsWrapperRef = useRef<HTMLDivElement>(null);

  const isHomeSelected = pathname === "/";
  const isReportsSelected = pathname.startsWith("/reports") || getActiveAppCategoryId(pathname, searchParams) === "reports";
  // The register isn't a rail item of its own (QBO has none) -- it's reached
  // from Bank transactions / Chart of accounts, both under Accounting, so
  // Accounting stays highlighted while on it.
  const activeCategoryId = pathname.startsWith("/register") ? "accounting" : getActiveAppCategoryId(pathname, searchParams);
  const isMoreAppsSelected = activeCategoryId
    ? MORE_APPS_CATEGORIES.some((category) => category.id === activeCategoryId)
    : pathname.startsWith("/all-apps");
  const moreAppsHref = MORE_APPS_CATEGORIES[0]?.items[0]?.href ?? "/all-apps";
  const isSettingsSelected = pathname.startsWith("/settings") || activeCategoryId === "settings";

  function scheduleOpen() {
    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    openTimerRef.current = setTimeout(() => setIsFlyoutOpen(true), HOVER_OPEN_DELAY_MS);
  }

  function cancelOpenAndClose() {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setIsFlyoutOpen(false);
  }

  function openImmediately() {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setIsFlyoutOpen(true);
  }

  // Keyboard-focus equivalent of the hover-intent open above: opens
  // instantly (no hover delay -- delay only makes sense for a mouse
  // passing through) and stays open as long as focus is anywhere inside
  // the trigger + flyout, closing only once focus actually leaves both.
  function handleFocusCapture() {
    openImmediately();
  }

  function handleBlurCapture(event: FocusEvent) {
    if (allAppsWrapperRef.current?.contains(event.relatedTarget as Node)) return;
    cancelOpenAndClose();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    cancelOpenAndClose();
    allAppsTriggerRef.current?.focus();
  }

  useEffect(() => {
    return () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
    };
  }, []);

  return (
    <aside className="side-nav relative flex h-full w-[var(--rail-width,72px)] shrink-0 flex-col justify-between border-r border-[var(--color-divider-tertiary)] bg-[var(--color-sidebar-background)]">
      <div className="flex flex-col">
        <div className="mx-[4px] flex flex-col pt-1">
          <NavSquareItem label="Home" icon={Home} href="/" active={isHomeSelected} />
          <NavSquareItem label="Reports" icon={BookOpen} href="/reports" active={isReportsSelected} />

          {/* Accounting / Expenses / Sales sit directly on the rail, as in QBO.
              Clicking lands on the category's first item; hovering (or focusing)
              opens a flyout listing every page in it, as in QBO. */}
          {PRIMARY_NAV_CATEGORIES.map(({ id, railLabel }) => {
            const category = ALL_APPS_CATEGORIES.find((candidate) => candidate.id === id);
            const landingHref = category?.items[0]?.href;
            if (!category || !landingHref) return null;
            return (
              <FlyoutNavItem key={id} label={railLabel} icon={category.icon} href={landingHref} active={activeCategoryId === id}>
                {(close) => <CategoryFlyout category={category} title={category.label} onNavigate={close} />}
              </FlyoutNavItem>
            );
          })}

          {/* "More apps" holds every category not promoted onto the rail.
              Hovering opens the flyout after a short delay; clicking navigates
              straight to its first page -- see UI_DESIGN_SYSTEM_PLAN.md Part 3.
              Keyboard-focus anywhere inside this wrapper (the trigger or,
              once open, the flyout's own links) opens it instantly and keeps
              it open; Escape closes it and returns focus to the trigger. */}
          <div
            ref={allAppsWrapperRef}
            className="relative"
            onMouseEnter={scheduleOpen}
            onMouseLeave={cancelOpenAndClose}
            onFocusCapture={handleFocusCapture}
            onBlurCapture={handleBlurCapture}
            onKeyDown={handleKeyDown}
          >
            <NavSquareItem
              ref={allAppsTriggerRef}
              label="More apps"
              icon={Ellipsis}
              href={moreAppsHref}
              active={isMoreAppsSelected || isFlyoutOpen}
            />
            {isFlyoutOpen ? (
              <div className="absolute left-[90%] top-0 z-50">
                <FlyIn>
                  <AppsFlyout onNavigate={cancelOpenAndClose} />
                </FlyIn>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mx-[4px] pb-2">
        <FlyoutNavItem label="Settings" icon={Settings2} href="/settings/ai" active={isSettingsSelected} alignBottom>
          {(close) => <CategoryFlyout category={GEAR_MENU} title={GEAR_MENU.label} onNavigate={close} />}
        </FlyoutNavItem>
      </div>
    </aside>
  );
}
