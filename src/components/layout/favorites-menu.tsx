"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { OPTIONS_EVENT, loadOptions } from "@/lib/display-options";
import { ALL_APPS_CATEGORIES } from "@/constants/apps";

const LABEL = new Map(ALL_APPS_CATEGORIES.flatMap((c) => c.items.map((i) => [i.href, i.label] as const)));

// RIGHTTOOL #255 Show Favorites in Right Click Menu
/** RightTool "Favorites in the right-click menu": right-click on empty space to jump to a favourite page. */
export function FavoritesMenu() {
  const router = useRouter();
  const [favorites, setFavorites] = useState<string[]>([]);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const load = () => setFavorites(loadOptions().favorites);
    load();
    window.addEventListener(OPTIONS_EVENT, load);
    return () => window.removeEventListener(OPTIONS_EVENT, load);
  }, []);
  useEffect(() => {
    if (favorites.length === 0) return setAt(null);
    const open = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      // Leave inputs, links, buttons and text selections to the browser's own menu.
      if (t.closest("input, textarea, select, a, button, [contenteditable], table") || window.getSelection()?.toString()) return;
      e.preventDefault();
      setAt({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 40 - favorites.length * 32) });
    };
    const close = () => setAt(null);
    document.addEventListener("contextmenu", open);
    document.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("contextmenu", open); document.removeEventListener("click", close); window.removeEventListener("scroll", close, true); };
  }, [favorites]);
  if (!at) return null;
  return (
    <ul role="menu" style={{ left: at.x, top: at.y }} className="fixed z-[200] w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 text-sm shadow-lg">
      {favorites.map((href) => (
        <li key={href}><button type="button" role="menuitem" onClick={() => { setAt(null); router.push(href); }} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-action-passive-subtle-hover)]">{LABEL.get(href) ?? href}</button></li>
      ))}
    </ul>
  );
}
