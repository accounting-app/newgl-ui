"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, forwardRef, useEffect, useRef, useState } from "react";
import { BookOpen, Bookmark, Ellipsis, Home, Settings2 } from "lucide-react";
import type { ComponentType, FocusEvent, KeyboardEvent, ReactNode, Ref } from "react";
import { BookmarksFlyout } from "@/components/bookmarks/bookmarks-flyout";
import { PreferencesModal } from "@/components/bookmarks/preferences-modal";
import { AppsFlyout, CategoryFlyout } from "@/components/layout/apps-flyout";
import { FlyIn } from "@/components/layout/fly-in";
import { GEAR_MENU, getActiveAppCategoryId } from "@/constants/apps";
import { navApps } from "@/lib/bookmarks/nav";
import { loadBookmarks, useBookmarkState } from "@/lib/bookmarks/store";

// Hover-intent delay before the flyout opens -- long enough that just
// passing over the icon on the way to something else doesn't pop it open.
const HOVER_OPEN_DELAY_MS = 350;

type NavSquareItemProps = {
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Without one, the item is a button that only opens its flyout. */
  href?: string;
  active?: boolean;
  showLabel?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
};

// forwardRef so SideNav can return keyboard focus to this exact trigger
// when the flyout it opens is dismissed via Escape. Focus/blur on the
// trigger itself is handled by the wrapping div's capture handlers in
// SideNav (focus/blur bubble up as focusin/focusout), so no dedicated
// prop is needed here.
const NavSquareItem = forwardRef<HTMLElement, NavSquareItemProps>(function NavSquareItem(
  { label, icon: Icon, href, active = false, showLabel = true, onClick, onMouseEnter, onMouseLeave },
  ref
) {
  const content = (
    <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-[var(--gbsg-nav-bar-icon-color)]">
      <div className={`side-nav-icon-shell ${active ? "side-nav-icon-shell-active" : ""}`}>
        <Icon className="h-5 w-5" />
      </div>
      {showLabel ? (
        <span className={`text-[11px] leading-none text-[var(--gbsg-nav-bar-text-color)] ${active ? "font-bold" : "font-normal"}`}>
          {label}
        </span>
      ) : null}
    </div>
  );
  const shared = { "aria-label": label, title: showLabel ? undefined : label, className: `group block w-full ${showLabel ? "h-16" : "h-12"}`, onClick, onMouseEnter, onMouseLeave };
  return href ? (
    <Link ref={ref as Ref<HTMLAnchorElement>} href={href} {...shared}>{content}</Link>
  ) : (
    <button ref={ref as Ref<HTMLButtonElement>} type="button" {...shared}>{content}</button>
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
  showLabel,
  children
}: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  href?: string;
  active: boolean;
  showLabel?: boolean;
  /** For the icon at the foot of the rail: the flyout grows upward. */
  alignBottom?: boolean;
  /** `hold(true)` keeps the flyout open while something in it is being typed. */
  children: (close: () => void, hold: (held: boolean) => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trigger = useRef<HTMLElement>(null);
  const held = useRef(false);
  const wrapper = useRef<HTMLDivElement>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const close = () => {
    clear();
    held.current = false;
    setOpen(false);
  };
  const leave = () => {
    if (!held.current) close();
  };
  useEffect(() => clear, []);
  // A held flyout closes on a click anywhere else.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <div
      ref={wrapper}
      className="relative"
      onMouseEnter={() => {
        clear();
        timer.current = setTimeout(() => setOpen(true), HOVER_OPEN_DELAY_MS);
      }}
      onMouseLeave={leave}
      onFocusCapture={() => {
        clear();
        setOpen(true);
      }}
      onBlurCapture={(event: FocusEvent) => {
        if (!wrapper.current?.contains(event.relatedTarget as Node)) leave();
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        close();
        trigger.current?.focus();
      }}
    >
      <NavSquareItem ref={trigger} label={label} icon={icon} href={href} active={active || open} showLabel={showLabel} onClick={href ? undefined : () => setOpen(true)} />
      {open ? <div className={`absolute left-full z-50 pl-1.5 ${alignBottom ? "bottom-0" : "top-0"}`}><FlyIn>{children(close, (next) => { held.current = next; })}</FlyIn></div> : null}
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
  const allAppsTriggerRef = useRef<HTMLElement>(null);
  const allAppsWrapperRef = useRef<HTMLDivElement>(null);

  const { prefs } = useBookmarkState();
  const [customizing, setCustomizing] = useState(false);
  useEffect(() => void loadBookmarks(), []);
  const apps = navApps(prefs);
  const railApps = apps.filter((app) => app.visible);
  const moreApps = apps.filter((app) => !app.visible).map((app) => app.category);
  const showLabel = prefs.showLabels;

  const isHomeSelected = pathname === "/";
  const isReportsSelected = pathname.startsWith("/reports") || getActiveAppCategoryId(pathname, searchParams) === "reports";
  // The register isn't a rail item of its own (QBO has none) -- it's reached
  // from Bank transactions / Chart of accounts, both under Accounting, so
  // Accounting stays highlighted while on it.
  const activeCategoryId = pathname.startsWith("/register") ? "accounting" : getActiveAppCategoryId(pathname, searchParams);
  const isMoreAppsSelected = activeCategoryId
    ? moreApps.some((category) => category.id === activeCategoryId)
    : pathname.startsWith("/all-apps");
  const moreAppsHref = moreApps[0]?.items[0]?.href ?? "/all-apps";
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
          <FlyoutNavItem label="Bookmarks" icon={Bookmark} active={false} showLabel={showLabel}>
            {(close, hold) => (
              <BookmarksFlyout
                onNavigate={close}
                onEditing={hold}
                onCustomize={() => {
                  close();
                  setCustomizing(true);
                }}
              />
            )}
          </FlyoutNavItem>
          <NavSquareItem label="Home" icon={Home} href="/" active={isHomeSelected} showLabel={showLabel} />
          <NavSquareItem label="Reports" icon={BookOpen} href="/reports" active={isReportsSelected} showLabel={showLabel} />

          {/* Accounting / Expenses / Sales sit directly on the rail, as in QBO.
              Clicking lands on the category's first item; hovering (or focusing)
              opens a flyout listing every page in it, as in QBO. */}
          {railApps.map(({ category, railLabel }) => {
            const landingHref = category.items[0]?.href;
            if (!landingHref) return null;
            return (
              <FlyoutNavItem key={category.id} label={railLabel} icon={category.icon} href={landingHref} active={activeCategoryId === category.id} showLabel={showLabel}>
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
              showLabel={showLabel}
            />
            {isFlyoutOpen ? (
              <div className="absolute left-[90%] top-0 z-50">
                <FlyIn>
                  <AppsFlyout categories={moreApps} onNavigate={cancelOpenAndClose} />
                </FlyIn>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mx-[4px] pb-2">
        <FlyoutNavItem label="Settings" icon={Settings2} href="/settings/ai" active={isSettingsSelected} alignBottom showLabel={showLabel}>
          {(close) => <CategoryFlyout category={GEAR_MENU} title={GEAR_MENU.label} onNavigate={close} />}
        </FlyoutNavItem>
      </div>
      {customizing ? <PreferencesModal onClose={() => setCustomizing(false)} /> : null}
    </aside>
  );
}
