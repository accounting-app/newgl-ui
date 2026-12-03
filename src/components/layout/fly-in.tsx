"use client";

import { useEffect, useState, type ReactNode } from "react";

// Wraps a pop-out menu so it eases in (a short fade and slide from the rail) instead of
// appearing at once, matching how the sub menu slides. It is mounted only while open, so the
// enter transition runs each time. Reduced-motion users get no animation.
export function FlyIn({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <div
      className={`transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${entered ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0"} ${className}`}
    >
      {children}
    </div>
  );
}
