import { Bookmark, BookOpen, Home, type LucideIcon } from "lucide-react";

import { ALL_PAGES } from "@/constants/apps";
import { REPORT_NAV_ITEMS } from "@/constants/reports";

/** Every page that can be bookmarked from the list, without opening it first. */
export const KNOWN_PAGES: ReadonlyArray<{ label: string; path: string }> = [
  { label: "Home", path: "/" },
  { label: "Standard reports", path: "/reports" },
  ...REPORT_NAV_ITEMS.map((report) => ({ label: report.label, path: report.href })),
  ...ALL_PAGES.filter((page) => !page.disabled && !page.locked).map((page) => ({ label: page.label, path: page.href })),
  { label: "Register", path: "/register" }
].filter((page, index, pages) => pages.findIndex((other) => other.path === page.path) === index);

const base = (path: string) => path.split("?")[0];

function knownPage(path: string) {
  return KNOWN_PAGES.find((page) => page.path === path) ?? KNOWN_PAGES.find((page) => base(page.path) === base(path));
}

/** A saved page's name, never taken from the screen that happens to be open. */
export function pageTitle(path: string): string {
  const known = knownPage(path);
  if (known) return known.label;
  const last = base(path).split("/").filter(Boolean).pop() ?? "Home";
  return (last.charAt(0).toUpperCase() + last.slice(1)).replace(/-/g, " ");
}

export function pageIcon(path: string): LucideIcon {
  const target = base(path);
  if (target === "/") return Home;
  if (target.startsWith("/reports")) return BookOpen;
  return (ALL_PAGES.find((page) => base(page.href) === target)?.icon as LucideIcon | undefined) ?? Bookmark;
}

/** For the screen that is open: the page's own name, else its heading. */
export function currentPageName(path: string): string {
  const heading = typeof document === "undefined" ? "" : document.querySelector("main h1")?.textContent?.trim();
  return knownPage(path)?.label ?? (heading || pageTitle(path));
}
