"use client";

import { useCompanyData } from "@/lib/local-store/use-company-data";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { useCompanyName } from "@/lib/company/use-company-name";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, localId } from "@/lib/local-store/use-local-collection";
import { removeReport, reportsOfType, saveReport, type SavedReport } from "@/lib/reports/saved-reports";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Maximize2, MessageSquareText, MoreVertical, Printer, RefreshCw, Mail, StickyNote } from "lucide-react";
import { useManagementReports } from "@/lib/reports/use-management-reports";
import { PayeeReportCustomize } from "@/components/reports/payee-report-customize";
import { DEFAULT_REPORT_SETTINGS, formatReportAmount, type ReportSettings } from "@/lib/reports/report-settings";
import { useToast } from "@/components/ui/toast/toast-context";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { useCustomers } from "@/lib/hooks/use-customers";
import { useVendors } from "@/lib/hooks/use-vendors";
import { listInvoices } from "@/lib/services/invoices-service";
import type { Invoice } from "@/lib/services/invoices-service";
import { buildHierarchyRowsMulti, neededParentNames } from "@/lib/accounting/account-hierarchy";
import { DEBIT_NORMAL_CATEGORIES } from "@/modules/accounting/domain/accounting-reports";
import type { Account, Transaction } from "@/modules/accounting/domain/models";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { reportRowsHtml } from "@/lib/print/rows-html";
import { REPORT_PERIOD_OPTIONS } from "@/constants/ui";
import { UNIT_LABEL, stepRangeWithMemory, stepUnit, type StepMemory } from "@/lib/accounting/report-period";

type Method = "cash" | "accrual";
type Row = { name: string; amount: number };

const LINK = "text-[var(--color-link-action)]";
const INCOME = new Set(["INCOME"]);
const OTHER_INCOME = new Set(["OTHER_INCOME"]);
const EXPENSE = new Set(["EXPENSE"]);
const OTHER_EXPENSE = new Set(["OTHER_EXPENSE"]);

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function rangeFor(preset: string, today = new Date()): { from: string; to: string } {
  const y = today.getFullYear();
  const m = today.getMonth();
  const day = new Date(y, m, today.getDate());
  const monday = day.getDay() === 0 ? -6 : 1 - day.getDay();
  switch (preset) {
    case "all_dates": return { from: "", to: "" };
    case "today": return { from: iso(day), to: iso(day) };
    case "yesterday": { const d = new Date(y, m, today.getDate() - 1); return { from: iso(d), to: iso(d) }; }
    case "this_week": return { from: iso(new Date(y, m, today.getDate() + monday)), to: iso(day) };
    case "last_week": return { from: iso(new Date(y, m, today.getDate() + monday - 7)), to: iso(new Date(y, m, today.getDate() + monday - 1)) };
    case "this_month": return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
    case "last_month": return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case "this_quarter": { const q = Math.floor(m / 3) * 3; return { from: iso(new Date(y, q, 1)), to: iso(new Date(y, q + 3, 0)) }; }
    case "last_quarter": { const q = Math.floor(m / 3) * 3 - 3; return { from: iso(new Date(y, q, 1)), to: iso(new Date(y, q + 3, 0)) }; }
    case "this_year": return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "last_year": return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    default: return { from: `${y}-01-01`, to: iso(day) };
  }
}

function longDate(from: string, to: string): string {
  if (!from && !to) return "All Dates";
  const f = new Date(`${from}T00:00:00`);
  const t = new Date(`${to}T00:00:00`);
  const month = (d: Date) => d.toLocaleString("en-US", { month: "long" });
  if (from && to && f.getFullYear() === t.getFullYear()) {
    return f.getMonth() === t.getMonth() && f.getDate() === t.getDate()
      ? `${month(f)} ${f.getDate()}, ${f.getFullYear()}`
      : `${month(f)} ${f.getDate()}-${month(t)} ${t.getDate()}, ${t.getFullYear()}`;
  }
  return `${from ? `${month(f)} ${f.getDate()}, ${f.getFullYear()}` : ""}-${to ? `${month(t)} ${t.getDate()}, ${t.getFullYear()}` : ""}`;
}

// QBO's report builder (/report/builder?token=PANDL&title=...). Only the
// "Profit and Loss <name>" report exists today: the ledger P&L filtered to
// the transactions filed under one customer or (kind=vendor) one vendor.
// RIGHTTOOL #271 SuperReports (covered by the report builder)
// RIGHTTOOL #291 SuperCustomReports (covered by saved reports and the report builder)
export function ReportBuilderPage() {
  const companyName = useCompanyName();
  const params = useSearchParams();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const customers = useCustomers();
  const vendors = useVendors();
  const title = params.get("title") ?? "Profit And Loss";
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  const nameId = params.get("nameId") ?? "";
  const isVendor = params.get("kind") === "vendor";
  const contact = (isVendor ? vendors.items : customers.items).find((c) => c.id === nameId);
  // QBO carries only the title; fall back to the name inside it ("Profit And Loss Airtek (Vendor)").
  const payeeName = contact?.name ?? title.replace(/^Profit And Loss\s*/i, "").replace(/\s*\((Vendor|Customer)\)\s*$/i, "").trim();

  const [preset, setPreset] = useState("this_year_to_date");
  const [{ from, to }, setRange] = useState(() => rangeFor("this_year_to_date"));
  const [method, setMethod] = useState<Method>("cash");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<"actions" | "more" | "presets" | "saveas" | null>(null);
  // Save As / Run Presets and the note, kept per company in this browser.
  const { activeCompany } = useCompany();
  const keyFor = (domain: string) => (activeCompany ? companyScopedKey(activeCompany.name, domain) : `newgl:phase1:pending:${domain}`);
  const [saved, setSaved] = useCompanyData<SavedReport<{ preset: string; from: string; to: string; method: Method; settings?: ReportSettings }>[]>(keyFor("saved-reports"), []);
  const [notes, setNotes] = useCompanyData<Record<string, string>>(keyFor("report-notes"), {});
  const [noteOpen, setNoteOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [tick, setTick] = useState(0);
  const [settings, setSettings] = useState<ReportSettings>(DEFAULT_REPORT_SETTINGS);
  const [customizing, setCustomizing] = useState(false);
  // Every amount on the page is written as Customize says; only totals carry the currency symbol.
  const money = (value: number, total = false) => formatReportAmount(value, settings, total).text;
  const [, setManagementReports] = useManagementReports();
  const [generatedAt, setGeneratedAt] = useState(() => new Date());

  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
    services.transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([]));
    listInvoices().then(setInvoices).catch(() => setInvoices([]));
    setGeneratedAt(new Date());
  }, [services, tick]);

  function pick(value: string) {
    setPreset(value);
    if (value !== "custom") setRange(rangeFor(value));
  }
  const stepMemory = useRef<StepMemory>(null);
  function stepPeriod(delta: number) {
    if (!from || !to) return;
    const next = stepRangeWithMemory(from, to, preset, delta, stepMemory.current);
    stepMemory.current = next.memory;
    setRange({ from: next.from, to: next.to });
    setPreset("custom");
  }

  const { sections, netIncome } = useMemo(() => {
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    // Cash basis only recognizes the part of an invoice's income that has been paid.
    const paidShare = new Map(invoices.filter((i) => i.postedTransactionId).map((i) => [i.postedTransactionId as string, i.paidAmount / i.amount]));
    const maps = { income: new Map<string, number>(), otherIncome: new Map<string, number>(), expense: new Map<string, number>(), otherExpense: new Map<string, number>() };
    for (const t of txns) {
      if ((t.payee ?? "").trim().toLowerCase() !== payeeName.trim().toLowerCase()) continue;
      if (from && t.transactionDate < from) continue;
      if (to && t.transactionDate > to) continue;
      const share = method === "cash" ? paidShare.get(t.id) ?? 1 : 1;
      if (share === 0) continue;
      for (const p of t.postings) {
        const account = accountById.get(p.accountId);
        if (!account) continue;
        const impact = DEBIT_NORMAL_CATEGORIES.has(account.category) ? (p.type === "DEBIT" ? p.amount : -p.amount) : (p.type === "CREDIT" ? p.amount : -p.amount);
        const bucket = INCOME.has(account.category) ? maps.income : OTHER_INCOME.has(account.category) ? maps.otherIncome : EXPENSE.has(account.category) ? maps.expense : OTHER_EXPENSE.has(account.category) ? maps.otherExpense : null;
        if (bucket) bucket.set(account.name, (bucket.get(account.name) ?? 0) + impact * share);
      }
    }
    const real = new Set(accounts.map((a) => a.name));
    const toRows = (map: Map<string, number>): Row[] => {
      const parents = neededParentNames([...map.keys()], real);
      parents.forEach((n) => map.set(n, map.get(n) ?? 0));
      return [...map.entries()].map(([name, amount]) => ({ name, amount })).filter((r) => Math.abs(r.amount) > 0.0001 || parents.has(r.name)).sort((a, b) => a.name.localeCompare(b.name));
    };
    const income = toRows(maps.income);
    const otherIncome = toRows(maps.otherIncome);
    const expense = toRows(maps.expense);
    const otherExpense = toRows(maps.otherExpense);
    // Totals of a parent-with-children are the children's sum, so count leaves only.
    const leafSum = (rows: Row[]) => rows.filter((r) => !rows.some((o) => o.name.startsWith(`${r.name}:`))).reduce((s, r) => s + r.amount, 0);
    const t = { income: leafSum(income), otherIncome: leafSum(otherIncome), expense: leafSum(expense), otherExpense: leafSum(otherExpense) };
    const netOperating = t.income - t.expense;
    const netOther = t.otherIncome - t.otherExpense;
    return {
      sections: { income, otherIncome, expense, otherExpense, t, netOperating, netOther },
      netIncome: netOperating + netOther
    };
  }, [accounts, txns, invoices, payeeName, from, to, method]);

  const toggle = (key: string) => setClosed((c) => ({ ...c, [key]: !c[key] }));
  const empty = sections.income.length + sections.expense.length + sections.otherIncome.length + sections.otherExpense.length === 0;

  function reportLines(): string[][] {
    const lines: string[][] = [[companyName], [title], [longDate(from, to)], [], ["", "Total"]];
    const add = (label: string, rows: Row[], total: number) => {
      if (!rows.length) return;
      lines.push([label]);
      buildHierarchyRowsMulti([rows]).forEach((r) => lines.push(["  ".repeat(r.depth + 1) + r.label, r.amount.toFixed(2)]));
      lines.push([`Total ${label}`, total.toFixed(2)]);
    };
    add("Income", sections.income, sections.t.income);
    add("Expenses", sections.expense, sections.t.expense);
    add("Other Income", sections.otherIncome, sections.t.otherIncome);
    add("Other Expenses", sections.otherExpense, sections.t.otherExpense);
    lines.push(["Net Income", netIncome.toFixed(2)]);
    return lines;
  }
  function emailReport() {
    setEmailRequest({
      kind: "REPORT",
      subject: `${title} - ${companyName}`,
      message: `Hello,\n\nHere is the ${title} report (${longDate(from, to)}).`,
      summary: `${title}, ${longDate(from, to)}`,
      html: reportRowsHtml([companyName, title, longDate(from, to)], reportLines().slice(4))
    });
  }
  function addToManagement() {
    setMenu(null);
    if (empty) return toast({ variant: "info", title: "There is nothing in this report to add" });
    setManagementReports((current) => [...current, { id: crypto.randomUUID(), title, period: longDate(from, to), rows: reportLines().slice(4), addedAt: new Date().toISOString() }]);
    toast({ variant: "success", title: "Added to Management reports" });
  }
  function exportCsv() {
    const lines = reportLines();
    const csv = lines.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${title.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const soon = (what: string) => () => { setMenu(null); toast({ variant: "info", title: `${what} isn't available yet` }); };
  const iconBtn = "rounded p-1.5 text-[var(--color-icon-secondary)] hover:bg-[var(--color-container-background-secondary)]";

  function Block({ id, label, rows, total, totalLabel }: { id: string; label: string; rows: Row[]; total: number; totalLabel?: string }) {
    if (!rows.length) return null;
    const open = !closed[id];
    return (
      <>
        <tr className="cursor-pointer select-none bg-[var(--color-report-row-alt)]" onClick={() => toggle(id)}>
          <td className="px-2 py-1.5">
            <span className="flex items-center gap-1.5">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{label}</span>
          </td>
          <td className="px-3 py-1.5 text-right">{open ? "" : money(total, true)}</td>
        </tr>
        {open && buildHierarchyRowsMulti([rows]).map((r) => (
          <tr key={r.fullName} className="border-b border-[var(--color-divider-tertiary)]">
            <td className="py-1.5 pr-2" style={{ paddingLeft: 24 + r.depth * 16 }}>{r.label}</td>
            <td className="px-3 py-1.5 text-right">{money(r.amount)}</td>
          </tr>
        ))}
        {open && (
          <tr className="border-y border-[var(--color-text-primary)] font-semibold">
            <td className="py-1.5 pl-6">{totalLabel ?? `Total ${label}`}</td>
            <td className="px-3 py-1.5 text-right">{money(total, true)}</td>
          </tr>
        )}
      </>
    );
  }
  const Total = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
    <tr className={`border-y border-[var(--color-text-primary)] bg-[var(--color-report-row-alt)] font-semibold ${strong ? "text-base" : ""}`}>
      <td className="px-2 py-1.5">{label}</td>
      <td className="px-3 py-1.5 text-right">{money(value, true)}</td>
    </tr>
  );

  return (
    <div className="min-h-screen bg-[var(--color-container-background-primary)] pb-10 text-sm text-[var(--color-text-primary)] print:bg-white">
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      {customizing ? <PayeeReportCustomize settings={settings} onChange={setSettings} onClose={() => setCustomizing(false)} /> : null}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-divider-tertiary)] px-6 pb-4 pt-4 print:hidden">
        <div>
          <div className="mb-3 flex items-center gap-4">
            <Link href={nameId ? `/${isVendor ? "vendor" : "customer"}detail?nameId=${nameId}` : "/reports"} className={`flex items-center gap-1 font-medium ${LINK}`}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />Back to reports
            </Link>
            <div className="flex items-center overflow-hidden rounded border border-[var(--color-input-border-primary)]">
              <button type="button" aria-label="Previous period" onClick={() => stepPeriod(-1)} className="px-3 py-1 hover:bg-[var(--color-container-background-secondary)]">«</button>
              <span className={`border-x border-[var(--color-input-border-primary)] px-6 py-1 ${LINK}`}>{(() => { const u = stepUnit(preset, from, to); return u ? UNIT_LABEL[u] : "Range"; })()}</span>
              <button type="button" aria-label="Next period" onClick={() => stepPeriod(1)} className="px-3 py-1 hover:bg-[var(--color-container-background-secondary)]">»</button>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs text-[var(--color-icon-secondary)]">Report period
              <select value={preset} onChange={(e) => pick(e.target.value)} className="mt-1 block h-10 w-48 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 text-sm text-[var(--color-text-primary)]">
                {REPORT_PERIOD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-[var(--color-icon-secondary)]">From
              <input type="date" value={from} onChange={(e) => { setPreset("custom"); setRange({ from: e.target.value, to }); }} className="mt-1 block h-10 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 text-sm text-[var(--color-text-primary)]" />
            </label>
            <label className="block text-xs text-[var(--color-icon-secondary)]">To
              <input type="date" value={to} onChange={(e) => { setPreset("custom"); setRange({ from, to: e.target.value }); }} className="mt-1 block h-10 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 text-sm text-[var(--color-text-primary)]" />
            </label>
            <div className="text-xs text-[var(--color-icon-secondary)]">Accounting method
              <div className="mt-1 flex h-10 overflow-hidden rounded border border-[var(--color-input-border-primary)]">
                {(["cash", "accrual"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={`px-4 text-sm capitalize ${method === m ? "bg-[var(--color-container-background-secondary)] text-[var(--color-text-primary)]" : "text-[var(--color-icon-secondary)]"}`}>{m}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-4">
          <FeedbackButton className="flex items-center gap-2 hover:underline"><MessageSquareText className="h-4 w-4" aria-hidden="true" />Give feedback</FeedbackButton>
          <div className="relative flex items-center gap-5">
            <div className="relative">
              <button type="button" onClick={() => setMenu(menu === "presets" ? null : "presets")} className={`flex items-center gap-1 ${LINK}`}>Run Presets<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></button>
              {menu === "presets" && (
                <div role="menu" className="absolute right-0 top-8 z-10 w-60 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                  {reportsOfType(saved, "payee-profit-loss").length === 0 ? <p className="px-3 py-2 text-[var(--color-icon-secondary)]">No saved versions yet. Use Save As.</p> : null}
                  {reportsOfType(saved, "payee-profit-loss").map((r) => (
                    <div key={r.id} className="flex items-center justify-between px-3 py-1.5 hover:bg-[var(--color-container-background-secondary)]">
                      <button type="button" role="menuitem" className={LINK} onClick={() => { setPreset(r.state.preset); setRange({ from: r.state.from, to: r.state.to }); setMethod(r.state.method); setSettings(r.state.settings ?? DEFAULT_REPORT_SETTINGS); setMenu(null); }}>{r.name}</button>
                      <button type="button" aria-label={`Delete ${r.name}`} className="text-xs text-[var(--color-icon-secondary)] hover:underline" onClick={() => setSaved((c) => removeReport(c, r.id))}>Delete</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button type="button" onClick={() => setMenu(menu === "actions" ? null : "actions")} className={`flex items-center gap-1 ${LINK}`}>Report Actions<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></button>
            {menu === "actions" && (
              <div className="absolute right-24 top-8 z-10 w-48 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                <button type="button" onClick={() => { setMenu(null); exportCsv(); }} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-container-background-secondary)]">Export to CSV</button>
                <button type="button" onClick={() => { setMenu(null); window.print(); }} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-container-background-secondary)]">Print</button>
              </div>
            )}
            <button type="button" onClick={() => setCustomizing(true)} className="rounded border border-[var(--color-text-primary)] px-4 py-2 hover:bg-[var(--color-container-background-secondary)]">Customize</button>
            <div className="relative">
              <button type="button" onClick={() => setMenu(menu === "saveas" ? null : "saveas")} className="rounded bg-[#0b4a3a] px-5 py-2 font-semibold text-white">Save As</button>
              {menu === "saveas" && (
                <div className="absolute right-0 top-12 z-10 w-64 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-3 shadow-lg">
                  <label htmlFor="save-report-name" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Name this version</label>
                  <input id="save-report-name" value={saveName} onChange={(e) => setSaveName(e.target.value)} className="h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2" />
                  <button type="button" disabled={!saveName.trim()} onClick={() => { setSaved((c) => saveReport(c, { name: saveName, reportType: "payee-profit-loss", state: { preset, from, to, method, settings } }, localId(), new Date().toISOString())); setSaveName(""); setMenu(null); toast({ variant: "success", title: "Saved", description: "Find it under Run Presets." }); }} className="mt-2 rounded bg-[#0b4a3a] px-4 py-1.5 font-semibold text-white disabled:opacity-60">Save</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-[1000px] rounded border border-[var(--color-divider-tertiary)] px-6 pb-6 pt-4 print:border-0">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--color-divider-tertiary)] pb-3 print:hidden">
          <span className="flex items-center gap-1">Compact | 100%<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></span>
          <Link href="/reports/balance-sheet" className="font-semibold text-[var(--color-link-action)] hover:underline">Open Balance Sheet</Link>
          <div className="relative flex items-center gap-1">
            <button type="button" aria-label="Refresh" title="Refresh" onClick={() => setTick((n) => n + 1)} className={iconBtn}><RefreshCw className="h-4 w-4" /></button>
            <button type="button" aria-label="Expand all" title="Expand / collapse all" onClick={() => setClosed((c): Record<string, boolean> => (Object.values(c).some(Boolean) ? {} : { income: true, expense: true, otherIncome: true, otherExpense: true }))} className={iconBtn}><Maximize2 className="h-4 w-4" /></button>
            <button type="button" aria-label="Email" title="Email" onClick={emailReport} className={iconBtn}><Mail className="h-4 w-4" /></button>
            <button type="button" aria-label="Print" title="Print" onClick={() => window.print()} className={iconBtn}><Printer className="h-4 w-4" /></button>
            <button type="button" aria-label="Export" title="Export to CSV" onClick={exportCsv} className={iconBtn}><Download className="h-4 w-4" /></button>
            <button type="button" aria-label="More" onClick={() => setMenu(menu === "more" ? null : "more")} className={iconBtn}><MoreVertical className="h-4 w-4" /></button>
            {menu === "more" && (
              <div className="absolute right-0 top-9 z-10 w-56 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                <button type="button" onClick={soon("Scheduling reports")} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-container-background-secondary)]">Schedule report</button>
                <button type="button" onClick={addToManagement} className="block w-full px-3 py-1.5 text-left hover:bg-[var(--color-container-background-secondary)]">Add to Management reports</button>
              </div>
            )}
          </div>
        </div>

        <div className="mb-4 text-center">
          {settings.visual.companyName ? <h1 className="text-2xl font-semibold">{companyName}</h1> : null}
          {settings.visual.reportTitle ? <p>{title}</p> : null}
          {settings.visual.reportPeriod ? <p className="font-medium">{longDate(from, to)}</p> : null}
        </div>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[var(--color-divider-tertiary)]">
              <th className="w-3/4 py-2" />
              <th className="border-l border-[var(--color-divider-tertiary)] px-3 py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            <Block id="income" label="Income" rows={sections.income} total={sections.t.income} />
            {sections.income.length > 0 && <Total label="Gross Profit" value={sections.t.income} />}
            <Block id="expense" label="Expenses" rows={sections.expense} total={sections.t.expense} />
            {(sections.income.length > 0 || sections.expense.length > 0) && <Total label="Net Operating Income" value={sections.netOperating} />}
            <Block id="otherIncome" label="Other Income" rows={sections.otherIncome} total={sections.t.otherIncome} />
            <Block id="otherExpense" label="Other Expenses" rows={sections.otherExpense} total={sections.t.otherExpense} />
            {(sections.otherIncome.length > 0 || sections.otherExpense.length > 0) && <Total label="Net Other Income" value={sections.netOther} />}
            <Total label="Net Income" value={netIncome} strong />
          </tbody>
        </table>
        {empty && <p className="py-6 text-center text-[var(--color-icon-secondary)]">No transactions for {payeeName || (isVendor ? "this vendor" : "this customer")} in this period.</p>}

        {notes["payee-profit-loss"] && !noteOpen ? <p className="mt-6 whitespace-pre-wrap rounded border border-[var(--color-divider-tertiary)] p-3 text-[var(--color-text-primary)]">{notes["payee-profit-loss"]}</p> : null}
        {noteOpen ? (
          <div className="mt-6 print:hidden">
            <label htmlFor="report-note" className="mb-1 block text-xs text-[var(--color-icon-secondary)]">Note on this report (printed with it)</label>
            <textarea id="report-note" value={notes["payee-profit-loss"] ?? ""} onChange={(e) => setNotes((c) => ({ ...c, ["payee-profit-loss"]: e.target.value }))} rows={3} className="w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] p-2 text-sm" />
            <button type="button" onClick={() => setNoteOpen(false)} className={`mt-2 text-sm font-medium ${LINK}`}>Done</button>
          </div>
        ) : null}
        <div className="mt-6 flex items-center gap-12 text-[var(--color-icon-secondary)]">
          <button type="button" onClick={() => setNoteOpen((v) => !v)} className={`flex items-center gap-1.5 ${LINK} print:hidden`}><StickyNote className="h-4 w-4" aria-hidden="true" />{notes["payee-profit-loss"] ? "Edit note" : "Add note"}</button>
          <span>{method === "cash" ? "Cash" : "Accrual"} basis&nbsp;&nbsp;|&nbsp;&nbsp;{generatedAt.toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</span>
        </div>
      </div>
    </div>
  );
}
