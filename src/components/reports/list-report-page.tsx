"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronLeft, ChevronsUpDown, ChevronUp, Download, MoveHorizontal, MoreVertical, Mail, Printer, RefreshCw, SlidersHorizontal, StickyNote } from "lucide-react";
import { ListReportCustomize } from "@/components/reports/list-report-customize";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { QBO_OUTLINE_BUTTON, QBO_SPLIT_MAIN_BUTTON } from "@/components/ui/qbo-button-styles";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { useCompanyName } from "@/lib/company/use-company-name";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { useCompanyData } from "@/lib/local-store/use-company-data";
import { companyScopedKey, localId } from "@/lib/local-store/use-local-collection";
import { printHtml } from "@/lib/print/transaction-print";
import { reportRowsHtml } from "@/lib/print/rows-html";
import { cellText, DENSITY_LABEL, DENSITY_PAD, filterRows, normalizeListSettings, sortRows, visibleColumns, ZOOMS, type ListColumn, type ListDensity, type ListReportSettings } from "@/lib/reports/list-report";
import { useManagementReports } from "@/lib/reports/use-management-reports";
import { removeReport, reportsOfType, saveReport, type SavedReport } from "@/lib/reports/saved-reports";
import { preparedText } from "@/lib/reports/report-settings";

type Sort = { key: string | null; dir: "asc" | "desc" };
type SavedState = { settings: ListReportSettings; density: ListDensity; zoom: number; sort: Sort };

const LINK = "text-sm font-medium text-[var(--color-qbo-link)] hover:underline";
const ICON = "rounded p-1.5 text-[var(--color-text-global)] hover:bg-[var(--color-container-background-secondary)]";
const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;

/**
 * QuickBooks' flat list report (Product/Service List and the like): Customize (filters, columns, number format, visuals),
 * Run Presets / Save As, the "Compact | 100%" view menu, and the icon buttons. Any list report can use it by passing columns and rows.
 */
export function ListReportPage<T>({ reportType, title, columns, rows, defaults, backHref = "/reports", onRefresh }: {
  reportType: string;
  title: string;
  columns: ListColumn<T>[];
  rows: T[];
  defaults: ListReportSettings;
  backHref?: string;
  onRefresh: () => void;
}) {
  const companyName = useCompanyName();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const keyFor = (domain: string) => (activeCompany ? companyScopedKey(activeCompany.name, domain) : `newgl:phase1:pending:${domain}`);
  const [saved, setSaved] = useCompanyData<SavedReport<SavedState>[]>(keyFor("saved-reports"), []);
  const [notes, setNotes] = useCompanyData<Record<string, string>>(keyFor("report-notes"), {});
  const [, setManagementReports] = useManagementReports();
  const [settings, setSettings] = useState(defaults);
  const [density, setDensity] = useState<ListDensity>("compact");
  const [zoom, setZoom] = useState(100);
  const [sort, setSort] = useState<Sort>({ key: null, dir: "asc" });
  const [fit, setFit] = useState(false);
  const [controlsHidden, setControlsHidden] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [menu, setMenu] = useState<"view" | "presets" | "save" | null>(null);
  const [saveName, setSaveName] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  const [preparedAt, setPreparedAt] = useState(() => new Date());
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => { if (!barRef.current?.contains(e.target as Node)) setMenu(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menu]);

  const shown = visibleColumns(columns, settings);
  const body = useMemo(() => sortRows(filterRows(rows, settings.filters, columns), sort.key, sort.dir, columns), [rows, settings.filters, sort, columns]);
  const tableData = (): ListData => ({ title, columns: shown.map((c) => c.label), rows: body.map((row) => shown.map((c) => cellText(row, c, settings).text)) });
  const note = notes[reportType] ?? "";

  function toggleSort(key: string) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  const exportCsv = () => downloadCsv(tableData(), title.replace(/[^A-Za-z0-9]+/g, "_"));
  const print = () => printHtml(listPrintHtml(tableData(), companyName));
  async function copy() {
    const data = tableData();
    try {
      await navigator.clipboard.writeText([data.columns, ...data.rows].map((r) => r.join("\t")).join("\n"));
      toast({ variant: "success", title: "Report copied to the clipboard" });
    } catch {
      toast({ variant: "error", title: "Could not copy the report" });
    }
  }
  function email() {
    const data = tableData();
    setEmailRequest({ kind: "REPORT", subject: `${title} - ${companyName}`, message: `Hello,\n\nHere is the ${title} report.`, summary: title, html: reportRowsHtml([companyName, title], [data.columns, ...data.rows]) });
  }
  function addToManagement() {
    const data = tableData();
    setManagementReports((current) => [...current, { id: crypto.randomUUID(), title, period: "", rows: [data.columns, ...data.rows], addedAt: new Date().toISOString() }]);
    toast({ variant: "success", title: "Added to Management reports" });
  }
  function refresh() {
    onRefresh();
    setPreparedAt(new Date());
  }
  function applyPreset(state: SavedState) {
    setSettings(normalizeListSettings(state.settings, columns, defaults));
    setDensity(state.density);
    setZoom(state.zoom);
    setSort(state.sort);
  }

  // Gridlines: horizontal lines between rows, vertical lines between cells, a frame around the table.
  const b = settings.borders;
  const horizontal = b === "horizontal" || b === "inner" || b === "horizontal_outer";
  const vertical = b === "vertical" || b === "inner" || b === "vertical_outer";
  const outer = b === "outer" || b === "horizontal_outer" || b === "vertical_outer";
  const line = "border-[var(--color-divider-tertiary)]";
  const presets = reportsOfType(saved, reportType);
  const popover = "absolute z-30 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] shadow-lg";
  const viewItem = (checked: boolean, text: string, onClick: () => void) => (
    <button key={text} type="button" role="menuitemradio" aria-checked={checked} onClick={() => { onClick(); setMenu(null); }} className="flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-container-background-secondary)]">
      <span className="w-4">{checked ? <Check className="h-4 w-4" aria-hidden="true" /> : null}</span>{text}
    </button>
  );

  return (
    <div className="min-h-screen bg-[var(--color-container-background-primary)] pb-10 text-sm text-[var(--color-text-primary)] print:bg-white">
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      {customizing ? <ListReportCustomize settings={settings} columns={columns} defaults={defaults} onApply={(next) => { setSettings(next); setCustomizing(false); }} onClose={() => setCustomizing(false)} /> : null}

      <div className="relative border-b border-[var(--color-divider-tertiary)] px-6 pb-4 pt-4 print:hidden">
        <Link href={backHref} className={`mb-5 flex w-fit items-center gap-1 ${LINK}`}><ChevronLeft className="h-4 w-4" aria-hidden="true" />Back to reports</Link>
        <div ref={barRef} className={`relative items-center justify-end gap-6 ${controlsHidden ? "hidden" : "flex"}`}>
          <div className="relative">
            <button type="button" aria-expanded={menu === "presets"} onClick={() => setMenu(menu === "presets" ? null : "presets")} className={LINK}>Run Presets</button>
            {menu === "presets" ? (
              <div role="menu" className={`${popover} right-0 top-8 w-64 py-2`}>
                {presets.length === 0 ? <p className="px-5 py-2.5 text-[var(--color-icon-secondary)]">No saved versions of this report yet. Use Save As.</p> : null}
                {presets.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-5 py-2 hover:bg-[var(--color-container-background-secondary)]">
                    <button type="button" role="menuitem" onClick={() => { applyPreset(p.state); setMenu(null); }} className="flex-1 text-left text-[var(--color-qbo-link)]">{p.name}</button>
                    <button type="button" aria-label={`Delete ${p.name}`} onClick={() => setSaved((c) => removeReport(c, p.id))} className="ml-3 text-xs text-[var(--color-icon-secondary)] hover:underline">Delete</button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <DropdownMenu
            trigger={(p) => <button type="button" {...p} className={`flex items-center gap-1 ${LINK}`}>Report Actions<span aria-hidden="true" className="ml-0.5 text-[10px]">▼</span></button>}
            items={[{ label: "Export Report to CSV", onSelect: exportCsv }, { label: "Copy Report to Clipboard", onSelect: () => void copy() }, { label: "Print", onSelect: print }]}
          />
          <button type="button" onClick={() => setCustomizing(true)} className={QBO_OUTLINE_BUTTON}><SlidersHorizontal className="h-4 w-4" aria-hidden="true" />Customize</button>
          <div className="relative">
            <button type="button" aria-expanded={menu === "save"} onClick={() => setMenu(menu === "save" ? null : "save")} className={`${QBO_SPLIT_MAIN_BUTTON} rounded-md`}>Save As</button>
            {menu === "save" ? (
              <div className={`${popover} right-0 top-12 w-72 p-4`}>
                <label htmlFor="save-list-report-name" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Name this version</label>
                <input id="save-list-report-name" autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} className="h-10 w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3" />
                <div className="mt-3 flex justify-end gap-3">
                  <button type="button" onClick={() => setMenu(null)} className={LINK}>Cancel</button>
                  <button type="button" disabled={!saveName.trim()} onClick={() => { setSaved((c) => saveReport(c, { name: saveName, reportType, state: { settings, density, zoom, sort } }, localId(), new Date().toISOString())); setSaveName(""); setMenu(null); toast({ variant: "success", title: "Saved", description: "Find it under Run Presets." }); }} className={`${QBO_SPLIT_MAIN_BUTTON} rounded-md disabled:opacity-60`}>Save</button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="relative print:hidden">
        <button type="button" aria-label={controlsHidden ? "Show report controls" : "Hide report controls"} title={controlsHidden ? "Show report controls" : "Hide report controls"} onClick={() => setControlsHidden((v) => !v)} className="absolute right-6 top-0 flex h-7 w-12 items-center justify-center rounded-b border border-t-0 border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] text-[var(--color-text-global)]">
          {controlsHidden ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>
      <div className="mx-auto mt-14 max-w-[1000px] rounded border border-[var(--color-divider-tertiary)] px-6 pb-6 pt-4 print:border-0">
        <div className="relative mb-4 flex items-center justify-between border-b border-[var(--color-divider-tertiary)] pb-3 print:hidden">
          <div className="relative">
            <button type="button" aria-expanded={menu === "view"} onClick={() => setMenu(menu === "view" ? null : "view")} className="flex items-center gap-1 text-lg text-[var(--color-text-global)]">{DENSITY_LABEL[density]} | {zoom}%<ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
            {menu === "view" ? (
              <div role="menu" className={`${popover} left-0 top-8 w-52 py-1`}>
                {(Object.keys(DENSITY_LABEL) as ListDensity[]).map((d) => viewItem(density === d, `${DENSITY_LABEL[d]} View`, () => setDensity(d)))}
                <div className="my-1 border-t border-[var(--color-divider-tertiary)]" />
                {ZOOMS.map((z) => viewItem(zoom === z, `Zoom To ${z}%`, () => setZoom(z)))}
              </div>
            ) : null}
          </div>
          <div className="relative flex items-center gap-1">
            <button type="button" aria-label="Refresh" title="Refresh" onClick={refresh} className={ICON}><RefreshCw className="h-5 w-5" /></button>
            <button type="button" aria-label="Fit columns to content" aria-pressed={fit} title="Fit columns to content" onClick={() => setFit((v) => !v)} className={`${ICON} ${fit ? "bg-[var(--color-container-background-secondary)]" : ""}`}><MoveHorizontal className="h-5 w-5" /></button>
            <button type="button" aria-label="Email" title="Email" onClick={email} className={ICON}><Mail className="h-5 w-5" /></button>
            <button type="button" aria-label="Print" title="Print" onClick={print} className={ICON}><Printer className="h-5 w-5" /></button>
            <button type="button" aria-label="Export" title="Export" onClick={exportCsv} className={ICON}><Download className="h-5 w-5" /></button>
            <DropdownMenu
              trigger={(p) => <button type="button" {...p} aria-label="More" className={ICON}><MoreVertical className="h-5 w-5" /></button>}
              items={[{ label: "Schedule report", disabled: true, onSelect: () => undefined }, { label: "Add to Management reports", onSelect: addToManagement }]}
            />
          </div>
        </div>

        <div style={{ zoom: zoom / 100 }}>
          <div className={`mb-4 flex flex-col ${settings.header.layout === "title" ? "flex-col-reverse" : ""} ${ALIGN[settings.header.align]}`}>
            {settings.header.companyName ? <h1 className="text-[26px] font-bold leading-tight text-[var(--color-text-global)]">{companyName}</h1> : null}
            {settings.header.reportTitle ? <p className={settings.header.companyName ? "text-base" : "text-xl font-bold text-[var(--color-text-global)]"}>{title}</p> : null}
          </div>

          <div className="overflow-x-auto">
            <table className={`${fit ? "w-auto" : "w-full"} border-collapse text-base text-[var(--color-text-global)] ${outer ? `border ${line}` : ""}`}>
              <thead>
                <tr className={`border-b-2 ${line} ${b === "default" ? `border-t` : ""}`}>
                  {shown.map((column, i) => (
                    <th key={column.key} className={`px-3 py-2.5 font-semibold ${column.numeric ? "text-right" : "text-left"} ${b === "default" ? `border-x ${line}` : vertical && i > 0 ? `border-l ${line}` : ""}`}>
                      <button type="button" onClick={() => toggleSort(column.key)} className={`flex w-full items-center gap-2 ${column.numeric ? "flex-row-reverse" : ""}`}>
                        {column.label}
                        {sort.key === column.key ? (sort.dir === "asc" ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />) : <ChevronsUpDown className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((row, index) => (
                  <tr key={index} className={`${horizontal || (b === "default" && index === body.length - 1) ? `border-b ${line}` : ""} ${settings.banded && index % 2 === 1 ? "bg-[var(--color-report-row-alt)]" : ""}`}>
                    {shown.map((column, i) => {
                      const cell = cellText(row, column, settings);
                      return <td key={column.key} className={`px-3 ${DENSITY_PAD[density]} ${column.numeric ? "text-right" : "text-left"} ${vertical && i > 0 ? `border-l ${line}` : ""} ${settings.negativeRed && cell.negative ? "text-[var(--color-negative)]" : ""}`}>{cell.text}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {body.length === 0 ? <p className="py-8 text-center text-[var(--color-icon-secondary)]">There is no data for this report.</p> : null}
        </div>

        {note && !noteOpen ? <p className="mt-6 whitespace-pre-wrap rounded border border-[var(--color-divider-tertiary)] p-3">{note}</p> : null}
        {noteOpen ? (
          <div className="mt-6 print:hidden">
            <label htmlFor="list-report-note" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Note on this report</label>
            <textarea id="list-report-note" value={note} onChange={(e) => setNotes((c) => ({ ...c, [reportType]: e.target.value }))} rows={3} className="w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] p-2" />
            <button type="button" onClick={() => setNoteOpen(false)} className={`mt-2 ${LINK}`}>Done</button>
          </div>
        ) : null}
        <div className="mt-14 flex items-center text-[var(--color-icon-secondary)]">
          <button type="button" onClick={() => setNoteOpen((v) => !v)} className={`mr-12 flex items-center gap-1.5 ${LINK} print:hidden`}><StickyNote className="h-4 w-4" aria-hidden="true" />{note ? "Edit note" : "Add note"}</button>
          <span className={`flex-1 ${ALIGN[settings.footer.align]}`}>{preparedText(preparedAt, { date: settings.footer.date, time: settings.footer.time })}</span>
        </div>
      </div>
    </div>
  );
}
