"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * A single row of pills that scrolls sideways when they don't all fit, with QuickBooks' "<" and ">" arrows
 * (each shown only when there is more to see in that direction).
 */
export function PillCarousel({ children }: { children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 1);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, children]);

  const scrollBy = (direction: 1 | -1) => track.current?.scrollBy({ left: direction * Math.max(160, (track.current?.clientWidth ?? 400) * 0.6), behavior: "smooth" });
  const arrow = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";

  return (
    <div className="flex min-w-0 items-center gap-1">
      {canLeft ? <button type="button" aria-label="Show earlier actions" onClick={() => scrollBy(-1)} className={arrow}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button> : null}
      <div ref={track} onScroll={measure} className="flex min-w-0 items-center gap-2 overflow-x-hidden scroll-smooth">{children}</div>
      {canRight ? <button type="button" aria-label="Show more actions" onClick={() => scrollBy(1)} className={arrow}><ChevronRight className="h-5 w-5" aria-hidden="true" /></button> : null}
    </div>
  );
}
