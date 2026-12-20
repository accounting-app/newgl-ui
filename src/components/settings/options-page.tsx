"use client";

import { useEffect, useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DEFAULT_OPTIONS, loadOptions, saveOptions, type DisplayOptions } from "@/lib/display-options";

const SHORTCUTS: [string, string][] = [
  ["Ctrl/Cmd + Shift + D, or \\", "Reconcile and register: delete the highlighted row"],
  ["Ctrl/Cmd + Shift + U", "Register: unreconcile the highlighted row"],
  ["V", "Reconcile: void the highlighted row"],
  ["Shift + click", "Select a range of rows in lists, reconcile and the register"],
  ["Enter in the amount search", "Reconcile: jump to the next row with that amount"],
  ["Ctrl + Left / Right", "Reports: previous / next period"]
];

/** One place for the RightTool-style options that work in the web app: how it looks and a few behaviour switches. Saved in this browser. */
export function OptionsPage() {
  const [o, setO] = useState<DisplayOptions>(DEFAULT_OPTIONS);
  useEffect(() => setO(loadOptions()), []);
  const set = (patch: Partial<DisplayOptions>) => { const next = { ...o, ...patch }; setO(next); saveOptions(next); };
  const toggle = (key: "colorBlindNegatives" | "highContrast" | "skipDeleteConfirm" | "landscapePrint", label: string, hint: string) => (
    <label className="flex items-start gap-3 border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
      <input type="checkbox" className="mt-1" checked={o[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      <span><span className="block font-medium text-[var(--color-text-global)]">{label}</span><span className="text-[var(--color-text-primary)]">{hint}</span></span>
    </label>
  );
  return (
    <div className="max-w-3xl px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-1`}>Options</h1>
      <p className="mb-5 text-sm text-[var(--color-text-primary)]">These are saved in this browser only.</p>
      <h2 className="mb-2 text-base font-semibold text-[var(--color-text-global)]">Appearance</h2>
      <div className="border-b border-[var(--color-divider-tertiary)] py-3 text-sm">
        <label className="mb-1 block font-medium text-[var(--color-text-global)]">Text size: {o.fontSize}%</label>
        <input type="range" min={80} max={150} step={5} value={o.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) })} className="w-64" aria-label="Text size" />
      </div>
      {toggle("colorBlindNegatives", "Colour-blind friendly negatives", "Negative amounts and errors show in orange instead of red.")}
      {toggle("highContrast", "Black text", "Darkens grey text for easier reading.")}
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Behaviour</h2>
      {toggle("skipDeleteConfirm", "Skip the confirmation on Delete", "Delete buttons act at once, without asking. Posting, voiding and other confirmations still ask.")}
      {toggle("landscapePrint", "Print landscape by default", "Every print uses landscape pages.")}
      <h2 className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Keyboard shortcuts</h2>
      <table className="mb-6 w-full text-sm"><tbody>{SHORTCUTS.map(([k, d]) => <tr key={k} className="border-b border-[var(--color-divider-tertiary)]"><td className="w-64 py-2 font-medium text-[var(--color-text-global)]">{k}</td><td className="py-2">{d}</td></tr>)}</tbody></table>
      <Button variant="secondary" onClick={() => set(DEFAULT_OPTIONS)}>Reset all options</Button>
    </div>
  );
}
