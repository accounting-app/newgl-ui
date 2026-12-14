"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";

export type DropdownMenuItem = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
};

type DropdownMenuProps = {
  /** Renders the trigger; spread `props` onto the element that should open the menu. */
  trigger: (props: { onClick: () => void; "aria-haspopup": "menu"; "aria-expanded": boolean }) => ReactNode;
  items: DropdownMenuItem[];
  align?: "left" | "right";
};

// Small action menu (QBO's "View report v" / "Save for later v" style).
// Closes on outside click, Escape, scrolling, or after picking an item. The menu is drawn on the page body, so
// a table or panel that scrolls its own content can't cut it off.
export function DropdownMenu({ trigger, items, align = "right" }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  // Placed from the trigger's position; opens upward when there is no room below and more room above.
  const [place, setPlace] = useState<CSSProperties>({ visibility: "hidden" });

  useLayoutEffect(() => {
    if (!open || !containerRef.current || !menuRef.current) {
      setPlace({ visibility: "hidden" });
      return;
    }
    const anchor = containerRef.current.getBoundingClientRect();
    const height = menuRef.current.offsetHeight + 4;
    const flipUp = window.innerHeight - anchor.bottom < height && anchor.top > window.innerHeight - anchor.bottom;
    setPlace({
      ...(flipUp ? { bottom: window.innerHeight - anchor.top + 4 } : { top: anchor.bottom + 4 }),
      ...(align === "right" ? { right: document.documentElement.clientWidth - anchor.right } : { left: anchor.left })
    });
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    function handleMouseDown(event: MouseEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    // A fixed menu would be left behind when its trigger moves.
    function handleMove(event: Event) {
      if (!(event.target instanceof Node && menuRef.current?.contains(event.target))) setOpen(false);
    }
    window.addEventListener("scroll", handleMove, true);
    window.addEventListener("resize", handleMove);
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("scroll", handleMove, true);
      window.removeEventListener("resize", handleMove);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      {trigger({ onClick: () => setOpen((current) => !current), "aria-haspopup": "menu", "aria-expanded": open })}
      {open
        ? createPortal(
        <div
          role="menu"
          ref={menuRef}
          style={place}
          className="fixed z-[70] min-w-[10rem] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-md"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="block w-full px-4 py-2 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)] disabled:cursor-not-allowed disabled:text-[var(--color-text-disabled)]"
            >
              {item.label}
            </button>
          ))}
        </div>,
            document.body
          )
        : null}
    </div>
  );
}
