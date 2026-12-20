"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type FilterDropdownOption = { value: string; label: string };

/** QuickBooks' report-filter dropdown: the chosen value on a field, a list with a check beside it, and a Search box when asked. */
export function FilterDropdown({ value, options, onChange, searchable = false, placeholder = "Select one", label }: { value: string; options: FilterDropdownOption[]; onChange: (value: string) => void; searchable?: boolean; placeholder?: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);

  const current = options.find((o) => o.value === value);
  const shown = query.trim() ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase())) : options;
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen((v) => !v); setQuery(""); }} className={`flex h-10 w-full items-center justify-between rounded border bg-[var(--color-input-background)] px-3 text-left text-sm text-[var(--color-text-primary)] ${open ? "border-2 border-[var(--color-qbo-green)]" : "border-[var(--color-input-border-primary)]"}`}>
        <span className={current ? "" : "text-[var(--color-icon-secondary)]"}>{current?.label ?? placeholder}</span>
        <ChevronDown className="h-4 w-4 text-[var(--color-text-global)]" aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 top-11 z-40 rounded-md border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-2 shadow-lg">
          {searchable ? (
            <div className="px-3 pb-2">
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search" className="h-10 w-full rounded border-2 border-[var(--color-qbo-green)] bg-[var(--color-input-background)] px-3 text-sm outline-none" />
            </div>
          ) : null}
          <ul role="listbox" className="max-h-72 overflow-y-auto">
            {shown.map((option) => (
              <li key={option.value} role="option" aria-selected={option.value === value}>
                <button type="button" onClick={() => { onChange(option.value); setOpen(false); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-container-background-secondary)]">
                  <span className="w-4 shrink-0">{option.value === value ? <Check className="h-4 w-4" aria-hidden="true" /> : null}</span>
                  {option.label}
                </button>
              </li>
            ))}
            {shown.length === 0 ? <li className="px-4 py-2.5 text-sm text-[var(--color-icon-secondary)]">No matches</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
