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

/** The name offered for a new bookmark: the page's own name, else its heading. */
export function pageName(path: string): string {
  const base = path.split("?")[0];
  const known = KNOWN_PAGES.find((page) => page.path === path) ?? KNOWN_PAGES.find((page) => page.path.split("?")[0] === base);
  if (known) return known.label;
  const heading = typeof document === "undefined" ? "" : document.querySelector("main h1")?.textContent?.trim();
  return (heading || "Bookmark").slice(0, 80);
}
