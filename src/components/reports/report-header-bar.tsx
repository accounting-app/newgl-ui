"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronUp, MoreVertical, SlidersHorizontal } from "lucide-react";
import { QBO_OUTLINE_BUTTON, QBO_SPLIT_MAIN_BUTTON } from "@/components/ui/qbo-button-styles";
import { REPORT_PERIOD_OPTIONS } from "@/constants/ui";

// The top of a QuickBooks report: Back link and year stepper, the period and accounting method, then
// Run Presets / Report Actions / Customize / Save As. The chevron folds the controls away.

const FIELD = "h-10 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 text-sm text-[var(--color-text-primary)]";
const LINK = "text-sm font-medium text-[var(--color-qbo-link)] hover:underline";
const COLLAPSED_KEY = "newgl:report-header-collapsed";

export type ReportAction = { label: string; onSelect: () => void };

type Props = {
  period: string;
  from: string;
  to: string;
  onPeriod: (value: string) => void;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onStepYear: (delta: number) => void;
  /** Profit and Loss only: the Cash / Accrual switch. */
  method?: "cash" | "accrual";
  onMethod?: (method: "cash" | "accrual") => void;
  /** Extra controls under the ⋮ button (Display columns by, Compare to). */
  moreOptions?: ReactNode;
  actions: ReportAction[];
  onCustomize: () => void;
  /** Row under the toolbar, e.g. the report tabs. */
  children?: ReactNode;
};

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) close(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, close]);
  return ref;
}

export function ReportHeaderBar({ period, from, to, onPeriod, onFrom, onTo, onStepYear, method, onMethod, moreOptions, actions, onCustomize, children }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState<"actions" | "more" | null>(null);
  const closeMenu = () => setMenu(null);
  const ref = useDismiss(menu !== null, closeMenu);

  useEffect(() => {
    try { setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1"); } catch { /* keep the default */ }
  }, []);
  function toggleCollapsed() {
    setCollapsed((current) => {
      try { window.localStorage.setItem(COLLAPSED_KEY, current ? "0" : "1"); } catch { /* not remembered */ }
      return !current;
    });
  }

  return (
    <div className="relative border-b border-[var(--color-divider-tertiary)] px-6 pb-3 pt-4 print:hidden">
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <Link href="/reports" className={`flex items-center gap-1 ${LINK}`}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />Back to Standard Reports
        </Link>
        <div className="flex items-center overflow-hidden rounded border border-[var(--color-input-border-primary)]">
          <button type="button" aria-label="Previous year" onClick={() => onStepYear(-1)} className="px-3 py-1.5 text-[var(--color-qbo-link)] hover:bg-[var(--color-container-background-secondary)]">«</button>
          <span className="border-x border-[var(--color-input-border-primary)] px-6 py-1.5 text-[var(--color-qbo-link)]">Year</span>
          <button type="button" aria-label="Next year" onClick={() => onStepYear(1)} className="px-3 py-1.5 text-[var(--color-qbo-link)] hover:bg-[var(--color-container-background-secondary)]">»</button>
        </div>
      </div>

      {!collapsed ? (
        <div ref={ref} className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs text-[var(--color-icon-secondary)]">Report period
              <select value={period} onChange={(e) => onPeriod(e.target.value)} className={`${FIELD} mt-1 block w-48`}>
                {REPORT_PERIOD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-[var(--color-icon-secondary)]">From
              <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className={`${FIELD} mt-1 block`} />
            </label>
            <label className="block text-xs text-[var(--color-icon-secondary)]">To
              <input type="date" value={to} onChange={(e) => onTo(e.target.value)} className={`${FIELD} mt-1 block`} />
            </label>
            {method && onMethod ? (
              <div className="text-xs text-[var(--color-icon-secondary)]">Accounting method
                <div className="mt-1 flex h-10 overflow-hidden rounded border border-[var(--color-input-border-primary)]">
                  {(["cash", "accrual"] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={method === m} onClick={() => onMethod(m)} className={`px-4 text-sm font-medium capitalize ${method === m ? "bg-[var(--color-container-background-secondary)] text-[var(--color-text-global)] shadow-[inset_0_0_0_2px_var(--color-qbo-green)]" : "text-[var(--color-icon-secondary)]"}`}>{m}</button>
                  ))}
                </div>
              </div>
            ) : null}
            {moreOptions ? (
              <div className="relative">
                <button type="button" aria-label="More options" aria-expanded={menu === "more"} onClick={() => setMenu(menu === "more" ? null : "more")} className="flex h-10 w-10 items-center justify-center rounded border border-[var(--color-input-border-primary)] text-[var(--color-icon-secondary)] hover:bg-[var(--color-container-background-secondary)]">
                  <MoreVertical className="h-4 w-4" />
                </button>
                {menu === "more" ? (
                  <div className="absolute left-0 top-12 z-20 flex w-64 flex-col gap-3 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">{moreOptions}</div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="relative flex items-center gap-5">
            <button type="button" disabled title="Run Presets needs saved reports, which aren't available yet" className={`${LINK} cursor-not-allowed opacity-50 hover:no-underline`}>Run Presets</button>
            <div className="relative">
              <button type="button" aria-expanded={menu === "actions"} onClick={() => setMenu(menu === "actions" ? null : "actions")} className={`flex items-center gap-1 ${LINK}`}>Report Actions<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></button>
              {menu === "actions" ? (
                <div role="menu" className="absolute right-0 top-8 z-20 w-60 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-2 shadow-lg">
                  {actions.map((action) => (
                    <button key={action.label} type="button" role="menuitem" onClick={() => { closeMenu(); action.onSelect(); }} className="block w-full px-5 py-2.5 text-left text-sm text-[var(--color-qbo-link)] hover:bg-[var(--color-container-background-secondary)]">{action.label}</button>
                  ))}
                </div>
              ) : null}
            </div>
            <button type="button" onClick={onCustomize} className={QBO_OUTLINE_BUTTON}><SlidersHorizontal className="h-4 w-4" aria-hidden="true" />Customize</button>
            <button type="button" disabled title="Saving reports isn't available yet" className={`${QBO_SPLIT_MAIN_BUTTON} cursor-not-allowed rounded-md opacity-60`}>Save As</button>
          </div>
        </div>
      ) : null}

      {children}

      <button
        type="button"
        onClick={toggleCollapsed}
        aria-label={collapsed ? "Show report controls" : "Hide report controls"}
        title={collapsed ? "Show report controls" : "Hide report controls"}
        className="absolute -bottom-3.5 right-6 z-10 flex h-7 w-12 items-center justify-center rounded-b border border-t-0 border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]"
      >
        {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </button>
    </div>
  );
}
