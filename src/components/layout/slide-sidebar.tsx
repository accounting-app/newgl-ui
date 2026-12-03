"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PanelLeftOpen } from "lucide-react";

// One slide-open sub menu for the whole app: the sidebar keeps its width animation, the
// floating toggle slides out and back in, and the choice is remembered per menu. The All apps
// menu and the Settings menu both use it, so they open, close and animate the same way.

// Storage can be unavailable (private window, blocked site data), so every access is guarded and
// the menu falls back to its default. The stored value is read after mount, not during render,
// so the server and the first client render agree.
function useSubmenuOpen(storageKey: string, defaultOpen: boolean): [boolean, (open: boolean) => void, boolean] {
  const [open, setOpen] = useState(defaultOpen);
  // Transitions only switch on after the stored value has been applied, so a remembered
  // "open" doesn't visibly slide in on every page load.
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored === "1") setOpen(true);
      else if (stored === "0") setOpen(false);
    } catch {
      // keep the default
    }
    const timer = window.setTimeout(() => setAnimate(true), 50);
    return () => window.clearTimeout(timer);
  }, [storageKey]);
  function update(next: boolean) {
    setOpen(next);
    try {
      window.localStorage.setItem(storageKey, next ? "1" : "0");
    } catch {
      // not persisted, still works for this visit
    }
  }
  return [open, update, animate];
}

export function SlideSidebar({
  storageKey,
  defaultOpen = false,
  widthClass,
  contentClassName,
  sidebar,
  children
}: {
  storageKey: string;
  defaultOpen?: boolean;
  /** Tailwind width of the open sidebar, e.g. "w-56". */
  widthClass: string;
  /** Classes for the page area beside the sidebar (padding, background). */
  contentClassName: string;
  /** The sidebar itself; call collapse() from its hide button. */
  sidebar: (collapse: () => void) => ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen, animate] = useSubmenuOpen(storageKey, defaultOpen);
  const motion = animate ? "transition-all duration-300 ease-out motion-reduce:transition-none" : "";
  return (
    <div className="flex h-full min-h-0">
      {/* The sidebar stays mounted so it can slide: the wrapper animates its width (pushing the
          content) while the sidebar inside slides left. */}
      <div className={`shrink-0 overflow-hidden ${motion} ${open ? widthClass : "w-0"}`} aria-hidden={!open} inert={!open}>
        <div className={`h-full ${widthClass} ${motion} ${open ? "translate-x-0" : "-translate-x-full"}`}>{sidebar(() => setOpen(false))}</div>
      </div>
      <div className={`relative min-w-0 flex-1 overflow-y-auto ${contentClassName} ${motion} ${open ? "" : "pl-12"}`}>
        {/* Floating toggle: slides out to the left when the sub menu opens and back in from the left when it closes. */}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Show sub menu"
          title="Show sub menu"
          tabIndex={open ? -1 : 0}
          className={`absolute left-0 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-r-lg border border-l-0 border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] text-[var(--color-icon-secondary)] shadow-md hover:text-[var(--color-text-global)] ${motion} ${
            open ? "pointer-events-none -translate-x-full opacity-0" : "translate-x-0 opacity-100"
          }`}
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
        </button>
        {children}
      </div>
    </div>
  );
}
