"use client";

import { loadOptions } from "@/lib/display-options";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { ChevronDown, Gem, PanelLeftClose } from "lucide-react";
import { SlideSidebar } from "@/components/layout/slide-sidebar";
import { ALL_APPS_CATEGORIES, getActiveAppCategoryId } from "@/constants/apps";

type AllAppsShellProps = Readonly<{
  children: ReactNode;
  /**
   * For pages outside /all-apps that still belong to one of its screens (the vendor
   * detail page belongs to Vendors): the /all-apps path whose menu item and section
   * should show as active.
   */
  activePath?: string;
}>;

// Exact path match, plus: an item's own query string (if it has one, e.g.
// Contractors' ?jobId=team vs ?jobId=expenses) must match the current
// URL's query too. Two items can share a path and only differ by query --
// they should never both read as active at once, and a plain
// startsWith-only path check would also wrongly mark BOTH "Overview"
// (/all-apps/expenses-bills) and "Expense transactions"
// (/all-apps/expenses-bills/expense-transactions) active while on the
// latter, since its path starts with the former's href.
function isItemActive(href: string, pathname: string, searchParams: URLSearchParams): boolean {
  const [itemPath, itemQuery] = href.split("?");
  if (pathname !== itemPath) return false;
  if (!itemQuery) return true;
  return [...new URLSearchParams(itemQuery)].every(([key, value]) => searchParams.get(key) === value);
}

// Same accordion-sidebar pattern as Settings (src/app/(app)/settings/layout.tsx),
// but a true accordion (one category open at a time, matching QBO's own
// "All apps" menu) rather than every category permanently expanded --
// sourced from ALL_APPS_CATEGORIES so this and the hover flyout
// (AppsFlyout) never drift apart.
//
// Reads useSearchParams (for the Contractors ?jobId= active-state check
// above) -- Next.js requires that behind a Suspense boundary, so the
// interactive part lives in its own component below, rendered inside
// <Suspense> with a static, non-highlighted version of the same nav as
// its fallback (avoids a layout shift during the brief pre-hydration gap).
const SUBMENU_OPEN_KEY = "newgl:all-apps-submenu-open";

// The sub menu beside the page content: slides open and closed, remembers the choice, and is
// shared by every /all-apps page and by pages like the vendor detail that live elsewhere.
export function AllAppsShell({ children, activePath }: AllAppsShellProps) {
  return (
    <SlideSidebar
      storageKey={SUBMENU_OPEN_KEY}
      widthClass="w-56"
      contentClassName="bg-[var(--color-container-background-primary)] p-5"
      sidebar={(collapse) => (
        <Suspense fallback={null}>
          <AllAppsSidebar onCollapse={collapse} activePath={activePath} />
        </Suspense>
      )}
    >
      {children}
    </SlideSidebar>
  );
}

function AllAppsSidebar({ onCollapse, activePath }: { onCollapse: () => void; activePath?: string }) {
  const realPathname = usePathname();
  const pathname = activePath ?? realPathname;
  const searchParams = useSearchParams();
  const activeCategoryId = getActiveAppCategoryId(pathname, searchParams);
  const [openId, setOpenId] = useState<string | null>(activeCategoryId ?? ALL_APPS_CATEGORIES[0]?.id ?? null);

  // This layout stays mounted while you move between /all-apps pages, so the
  // initial state above only covers the first load. Landing on another
  // category -- e.g. clicking Sales on the side rail while Expenses is open
  // here -- must open that category too. Tracked during render (React's
  // "adjust state when a prop changes" pattern) rather than in an effect, so
  // there's no frame showing the wrong section open. Manually collapsing or
  // expanding a section is untouched: this only fires when the active
  // category itself changes.
  const [syncedCategoryId, setSyncedCategoryId] = useState(activeCategoryId);
  if (activeCategoryId !== syncedCategoryId) {
    setSyncedCategoryId(activeCategoryId);
    if (activeCategoryId) setOpenId(activeCategoryId);
  }

  return (
    <aside className="flex h-full w-56 shrink-0 flex-col overflow-y-auto border-r border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-2 py-4">
      <div className="mb-4 flex items-center justify-between px-2">
        <h1 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">All apps</h1>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Hide sub menu"
          title="Hide sub menu"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <nav className="flex flex-col gap-0.5">
        {ALL_APPS_CATEGORIES.map((category) => {
          const CategoryIcon = category.icon;
          const isOpen = openId === category.id;

          if (category.locked) {
            return (
              <div
                key={category.id}
                title="Not available on this plan"
                className="flex cursor-not-allowed items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm font-medium text-[var(--color-text-disabled)]"
              >
                <span className="flex items-center gap-2.5">
                  <CategoryIcon className="h-4 w-4" aria-hidden="true" />
                  {category.label}
                </span>
                <Gem className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
            );
          }

          return (
            <div key={category.id}>
              <button
                type="button"
                onClick={() => setOpenId((current) => (current === category.id ? null : category.id))}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <CategoryIcon className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                  {category.label}
                </span>
                <ChevronDown className={`h-4 w-4 text-[var(--color-icon-secondary)] transition-transform ${isOpen ? "" : "-rotate-90"}`} aria-hidden="true" />
              </button>

              {/* Always mounted so the section can animate: the row height eases between 0fr and 1fr and
                  the links fade; inert keeps a closed section out of the tab order. */}
              <div
                aria-hidden={!isOpen}
                inert={!isOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              >
              <div className="overflow-hidden">
                <div className="mb-1 mt-0.5 flex flex-col gap-0.5">
                  {category.items.map((item) => {
                    const ItemIcon = item.icon;
                    if (item.locked || item.disabled) {
                      return (
                        <div
                          key={`${item.href}-${item.label}`}
                          title={item.disabled ? "Not available yet" : "Not available on this plan"}
                          className="flex cursor-not-allowed items-center justify-between gap-2.5 rounded-lg py-2 pl-8 pr-2 text-sm text-[var(--color-text-disabled)]"
                        >
                          <span className="flex items-center gap-2.5">
                            <ItemIcon className="h-4 w-4" aria-hidden="true" />
                            {item.label}
                          </span>
                          {item.locked ? <Gem className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </div>
                      );
                    }
                    const active = isItemActive(item.href, pathname, searchParams);
                    return (
                      <Link
                        key={`${item.href}-${item.label}`}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        // RIGHTTOOL #4 Auto-Close Left Nav
                        onClick={() => { if (loadOptions().autoCloseNav) onCollapse(); }}
                        className={`flex items-center gap-2.5 rounded-lg py-2 pl-8 pr-2 text-sm font-medium transition-colors ${
                          active
                            ? "bg-[var(--color-action-passive-subtle-active)] text-[var(--color-text-global)]"
                            : "text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
                        }`}
                      >
                        <ItemIcon className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
