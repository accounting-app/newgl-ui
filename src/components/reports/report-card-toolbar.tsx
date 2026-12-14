"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Download, Mail, Maximize2, MoreVertical, Printer, RefreshCw } from "lucide-react";

// The strip above a QuickBooks report: Compact | 100% (row spacing and zoom), the link to the sister report,
// and the icon buttons.

export type Density = "compact" | "comfortable";
const ZOOMS = [75, 100, 125];
const ICON = "rounded p-1.5 text-[var(--color-icon-secondary)] hover:bg-[var(--color-container-background-secondary)] disabled:cursor-not-allowed disabled:opacity-50";

type Props = {
  density: Density;
  zoom: number;
  onDensity: (density: Density) => void;
  onZoom: (zoom: number) => void;
  sisterHref: string;
  sisterLabel: string;
  onRefresh: () => void;
  onToggleAll: () => void;
  onPrint: () => void;
  onExport: () => void;
  onEmail?: () => void;
  onAddToManagement: () => void;
};

export function ReportCardToolbar({ density, zoom, onDensity, onZoom, sisterHref, sisterLabel, onRefresh, onToggleAll, onPrint, onExport, onEmail, onAddToManagement }: Props) {
  const [menu, setMenu] = useState<"view" | "more" | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setMenu(null); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menu]);

  const panel = "absolute top-9 z-20 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg";
  const option = (selected: boolean) => `flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-[var(--color-container-background-secondary)] ${selected ? "font-semibold text-[var(--color-text-global)]" : "text-[var(--color-text-primary)]"}`;

  return (
    <div ref={ref} className="mb-4 flex items-center justify-between border-b border-[var(--color-divider-tertiary)] pb-3 print:hidden">
      <div className="relative">
        <button type="button" aria-expanded={menu === "view"} onClick={() => setMenu(menu === "view" ? null : "view")} className="flex items-center gap-1 text-sm text-[var(--color-text-primary)]">
          <span className="capitalize">{density}</span> | {zoom}%<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {menu === "view" ? (
          <div className={`${panel} left-0 w-44`} role="menu">
            <p className="px-4 pb-1 pt-2 text-xs text-[var(--color-icon-secondary)]">Row spacing</p>
            {(["compact", "comfortable"] as const).map((d) => <button key={d} type="button" role="menuitemradio" aria-checked={density === d} onClick={() => onDensity(d)} className={`${option(density === d)} capitalize`}>{d}</button>)}
            <p className="px-4 pb-1 pt-2 text-xs text-[var(--color-icon-secondary)]">Zoom</p>
            {ZOOMS.map((z) => <button key={z} type="button" role="menuitemradio" aria-checked={zoom === z} onClick={() => onZoom(z)} className={option(zoom === z)}>{z}%</button>)}
          </div>
        ) : null}
      </div>

      <Link href={sisterHref} className="text-sm font-semibold text-[var(--color-qbo-link)] hover:underline">{sisterLabel}</Link>

      <div className="relative flex items-center gap-1">
        <button type="button" aria-label="Refresh" title="Refresh" onClick={onRefresh} className={ICON}><RefreshCw className="h-4 w-4" /></button>
        <button type="button" aria-label="Expand or collapse all rows" title="Expand / collapse all rows" onClick={onToggleAll} className={ICON}><Maximize2 className="h-4 w-4" /></button>
        <button type="button" aria-label="Email" title="Email this report" onClick={onEmail} disabled={!onEmail} className={ICON}><Mail className="h-4 w-4" /></button>
        <button type="button" aria-label="Print" title="Print" onClick={onPrint} className={ICON}><Printer className="h-4 w-4" /></button>
        <button type="button" aria-label="Export" title="Export to CSV" onClick={onExport} className={ICON}><Download className="h-4 w-4" /></button>
        <button type="button" aria-label="More" aria-expanded={menu === "more"} onClick={() => setMenu(menu === "more" ? null : "more")} className={ICON}><MoreVertical className="h-4 w-4" /></button>
        {menu === "more" ? (
          <div className={`${panel} right-0 w-60`} role="menu">
            <button type="button" role="menuitem" disabled title="Scheduling reports isn't available yet" className={`${option(false)} cursor-not-allowed opacity-50`}>Schedule report</button>
            <button type="button" role="menuitem" onClick={() => { setMenu(null); onAddToManagement(); }} className={option(false)}>Add to Management reports</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
