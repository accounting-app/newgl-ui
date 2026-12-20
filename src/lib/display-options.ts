// RightTool options we can honour without an extension: appearance and a few behaviour switches. Saved in this browser.
export type DisplayOptions = {
  fontSize: number; // percent of normal
  colorBlindNegatives: boolean; // negatives in orange instead of red
  highContrast: boolean; // black text
  skipDeleteConfirm: boolean; // RT 187
  landscapePrint: boolean; // reports print landscape by default
};
export const DEFAULT_OPTIONS: DisplayOptions = { fontSize: 100, colorBlindNegatives: false, highContrast: false, skipDeleteConfirm: false, landscapePrint: false };
const KEY = "newgl:display-options:v1";
export const OPTIONS_EVENT = "newgl:display-options";

export function loadOptions(): DisplayOptions {
  if (typeof window === "undefined") return DEFAULT_OPTIONS;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<DisplayOptions>;
    const size = Number(raw.fontSize);
    return { ...DEFAULT_OPTIONS, ...raw, fontSize: Number.isFinite(size) ? Math.min(150, Math.max(80, size)) : 100 };
  } catch {
    return DEFAULT_OPTIONS;
  }
}
export function saveOptions(o: DisplayOptions) {
  window.localStorage.setItem(KEY, JSON.stringify(o));
  window.dispatchEvent(new Event(OPTIONS_EVENT));
}
export function applyOptions(o: DisplayOptions) {
  const root = document.documentElement;
  root.style.fontSize = o.fontSize === 100 ? "" : `${o.fontSize}%`;
  root.toggleAttribute("data-cb-negatives", o.colorBlindNegatives);
  root.toggleAttribute("data-high-contrast", o.highContrast);
  document.getElementById("newgl-landscape")?.remove();
  if (o.landscapePrint) {
    const style = document.createElement("style");
    style.id = "newgl-landscape";
    style.textContent = "@page { size: landscape; }";
    document.head.append(style);
  }
}
