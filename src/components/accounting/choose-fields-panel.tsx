"use client";

import { X } from "lucide-react";

/** QBO's "Choose what you use" side panel: a checkbox for each optional part of a form. */
export function ChooseFieldsPanel<K extends string>({ note, options, shown, onChange, onClose }: { note: string; options: readonly (readonly [K, string])[]; shown: Record<K, boolean>; onChange: (key: K, on: boolean) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-black/30">
      <button type="button" aria-label="Close panel" tabIndex={-1} className="h-full flex-1" onClick={onClose} />
      <aside role="dialog" aria-label="Choose what you use" className="flex h-full w-[min(420px,94vw)] flex-col overflow-y-auto bg-[var(--color-container-background-primary)] px-8 pb-8 pt-6 shadow-2xl">
        <div className="relative text-center">
          <h2 className="text-lg text-[var(--color-text-global)]">Choose what you use</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-0 top-0 -mt-1 rounded-md p-1.5 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-6 text-base">{note}</p>
        {options.map(([key, label]) => (
          <label key={key} className="mt-5 flex cursor-pointer items-center gap-3 text-base text-[var(--color-text-global)]">
            <input type="checkbox" checked={shown[key]} onChange={(event) => onChange(key, event.target.checked)} className="h-5 w-5 cursor-pointer rounded accent-[var(--color-ui-primary)]" />
            {label}
          </label>
        ))}
      </aside>
    </div>
  );
}
