"use client";

import { externalServices, OFF_REASON } from "@/lib/external-services";
import type { CreateInvoiceInput } from "@/lib/services/invoices-service";
import { PaymentLinkDialog } from "@/components/sales/payment-link-dialog";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { useEffect, useMemo, useRef, useState } from "react";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { salesFunnel } from "@/lib/sales/funnel";
import { qboDateFromIso } from "@/lib/accounting/transaction-search";
import type { Transaction } from "@/modules/accounting/domain/models";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, ChevronRight, Eye, EyeOff, Gem, HelpCircle, Info, Maximize, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import type { Invoice } from "@/lib/services/invoices-service";
import { PillCarousel } from "@/components/shared/pill-carousel";
import { CreateActionsPanel, type CreateActionGroup } from "@/components/shared/create-actions-panel";
import { InvoiceFormDrawer } from "@/components/sales/invoice-form-drawer";
import { useSalesData } from "@/components/sales/use-sales-data";
import { inRange, monthlyComparison, niceMax, periodRange, periodTitle, total, type SpendEntry, type SpendPeriod } from "@/lib/expenses/spend";
import { localTodayIso } from "@/shared/utils/date";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const DURATION_LABELS = { month: "This month", quarter: "This quarter", year: "This year" } as const;
const DURATION_PERIOD: Record<keyof typeof DURATION_LABELS, SpendPeriod> = { month: "this-month", quarter: "this-quarter", year: "this-year" };

const DEFAULT_FAVORITES = ["get-paid-online", "create-invoice", "create-payment-link", "create-recurring-payment", "create-sales-receipt", "record-payment"];

type CreateAction = { id: string; label: string; disabledReason?: string; onClick?: () => void };

const STRIPS = { grey: "var(--color-container-background-accent)", light: "#2ecc4f", mid: "#00b44a", dark: "#00963f" };

function FunnelStage({ label, value, help, strip, badge, onDetails, last = false }: { label: string; value: string; help?: string; strip: string; badge?: string; onDetails?: () => void; last?: boolean }) {
  return (
    <div className="flex min-w-[160px] flex-1 items-center gap-1">
      <div className="group relative h-full min-h-[170px] flex-1 rounded-lg border border-t-[6px] border-[var(--color-divider-tertiary)] p-4 transition-colors hover:bg-[var(--color-container-background-accent)] focus-within:bg-[var(--color-container-background-accent)]" style={{ borderTopColor: strip }}>
        <p className="flex items-center gap-2 text-base text-[var(--color-text-primary)]">
          {label}
          {help ? <span title={help} aria-label={help} className="inline-flex"><HelpCircle className="h-[18px] w-[18px]" aria-hidden="true" /></span> : null}
        </p>
        <p className="mt-1 text-2xl font-semibold text-[var(--color-text-global)]">{value}</p>
        {badge ? (
          <span className="mt-2 inline-flex items-center gap-1.5 rounded bg-[#c9f2d3] px-2 py-0.5 text-xs font-medium text-[#0a5c24]">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {badge}
          </span>
        ) : null}
        {onDetails ? <button type="button" onClick={onDetails} className="absolute bottom-4 left-4 text-sm font-semibold text-[var(--color-link-action)] opacity-0 hover:underline focus:opacity-100 group-hover:opacity-100">View details</button> : null}
      </div>
      {!last ? <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-primary)]" aria-hidden="true" /> : null}
    </div>
  );
}

// Phase 1: UI-only, local data. Real payment collection ("Activate
// payments", online invoices customers can pay directly, deposits landing
// in a bank feed) needs a payments processor integration this app doesn't
// have, so those stay honestly disabled -- see SALES_CREATE_ACTIONS below
// and the funnel's "Create a new payment request" stage.
const OVERVIEW_CARDS = [
  { id: "funnel", label: "Sales & Get Paid funnel" },
  { id: "income", label: "Income over time" }
];

export function SalesOverviewPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const router = useRouter();
  const { customers, productsServices, invoices, addInvoice, addCustomer, loading } = useSalesData();

  const [showInvoiceDrawer, setShowInvoiceDrawer] = useState(false);
  const [showPaymentLink, setShowPaymentLink] = useState(false);
  const [showAllActions, setShowAllActions] = useState(false);
  const [glanceHidden, setGlanceHidden] = useState(false);

  const visibleKey = activeCompany ? companyScopedKey(activeCompany.name, "sales-overview-hidden") : "newgl:phase1:pending:sales-overview-hidden";
  // Customize: which of the three cards show, remembered per company.
  const cardsKey = activeCompany ? companyScopedKey(activeCompany.name, "sales-overview-cards") : "newgl:phase1:pending:sales-overview-cards";
  const [hiddenCards, setHiddenCards] = usePersistedJSON<string[]>(cardsKey, []);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const customizeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!customizeOpen) return;
    const close = (event: MouseEvent) => {
      if (customizeRef.current && !customizeRef.current.contains(event.target as Node)) setCustomizeOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [customizeOpen]);
  const showCard = (id: string) => !hiddenCards.includes(id);
  const [funnelRange, setFunnelRange] = useState("30");
  const [duration, setDuration] = useState<"month" | "quarter" | "year">("month");
  const [compareToPrevYear, setCompareToPrevYear] = usePersistedJSON(visibleKey, false);

  const today = localTodayIso();
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  useEffect(() => {
    services.transactionService.listTransactions().then(setTransactions).catch(() => setTransactions([]));
  }, [services, activeCompany?.name]);
  const funnel = useMemo(() => salesFunnel(invoices, transactions, periodRange("last-30", today)), [invoices, transactions, today]);

  // Income: what paid invoices came to, by invoice date.
  const incomeEntries = useMemo<SpendEntry[]>(
    () => invoices.filter((i) => i.status === "PAID").map((i) => ({ id: i.id, date: i.invoiceDate, amount: i.amount, payee: "", category: "" })),
    [invoices]
  );
  const period = DURATION_PERIOD[duration];
  const incomeNow = total(inRange(incomeEntries, periodRange(period, today)));
  const incomeBefore = total(inRange(incomeEntries, { from: `${Number(periodRange(period, today).from.slice(0, 4)) - 1}${periodRange(period, today).from.slice(4)}`, to: `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` }));
  const bars = useMemo(() => {
    if (duration !== "month") return monthlyComparison(incomeEntries, period, today).map((m) => ({ key: m.key, label: m.label, current: m.current, previous: m.previous }));
    const [year, month] = today.split("-").map(Number);
    const days = new Date(year, month, 0).getDate();
    const sum = (prefix: string, day: number) => total(incomeEntries.filter((e) => e.date === `${prefix}-${String(day).padStart(2, "0")}`));
    return Array.from({ length: days }, (_, i) => ({ key: String(i + 1), label: [1, 5, 10, 15, 20, 25, days].includes(i + 1) ? String(i + 1) : "", current: sum(today.slice(0, 7), i + 1), previous: sum(`${year - 1}-${String(month).padStart(2, "0")}`, i + 1) }));
  }, [incomeEntries, duration, period, today]);
  const barMax = niceMax(Math.max(...bars.flatMap((b) => [b.current, compareToPrevYear ? b.previous : 0]), 0) || 1);
  const against = duration === "month" ? new Date(today).toLocaleString("en-US", { month: "short", timeZone: "UTC" }) + `, ${Number(today.slice(0, 4)) - 1}` : periodTitle(period, today).replace(/\d{4}$/, (y) => String(Number(y) - 1));
  const difference = incomeNow - incomeBefore;

  const SALES_CREATE_ACTIONS: CreateAction[] = [
    { id: "get-paid-online", label: "Get paid online", disabledReason: externalServices.payments ? undefined : OFF_REASON.payments, onClick: () => router.push("/paymentsactivation?p_prioritycode=getpaidonline") },
    { id: "create-invoice", label: "Create invoice", onClick: () => router.push("/invoice") },
    { id: "create-payment-link", label: "Create payment link", disabledReason: externalServices.payments ? undefined : OFF_REASON.payments, onClick: () => router.push("/paymentrequests") },
    { id: "create-recurring-payment", label: "Create recurring payment", onClick: () => router.push("/salesreceipt?recurring=1") },
    { id: "create-sales-receipt", label: "Create sales receipt", onClick: () => router.push("/salesreceipt") },
    { id: "record-payment", label: "Record payment", onClick: () => router.push("/recvpayment") },
    { id: "add-customer", label: "Add customer", onClick: () => router.push("/all-apps/customer-hub/customers?new=1") },
    { id: "create-estimate", label: "Create estimate", onClick: () => router.push("/estimate") },
    {
      id: "create-statement",
      label: "Create statement",
      onClick: () => router.push("/statements")
    },
    { id: "create-refund-receipt", label: "Create refund receipt", onClick: () => router.push("/refundreceipt") },
    { id: "add-product-or-service", label: "Add product or service", onClick: () => router.push("/items?jobId=sales-payments&itemId=new&itemType=SERVICE") },
    { id: "add-bank-deposit", label: "Add bank deposit", disabledReason: "Not available from here yet" },
    { id: "add-inventory-item", label: "Add product or service", onClick: () => router.push("/items?jobId=sales-payments&itemId=new&itemType=NON_INVENTORY") }
  ];
  const pick = (ids: string[]) => ids.map((id) => SALES_CREATE_ACTIONS.find((a) => a.id === id)).filter((a): a is CreateAction => Boolean(a));
  const actionGroups: CreateActionGroup[] = [
    { title: "Customers", actions: pick(["add-customer", "create-estimate", "create-statement", "create-invoice", "get-paid-online", "create-recurring-payment", "create-sales-receipt", "create-refund-receipt", "record-payment", "create-payment-link"]) },
    { title: "Other", actions: pick(["add-product-or-service", "add-bank-deposit"]) },
    { title: "Inventory", actions: pick(["add-inventory-item"]) }
  ];
  const favoritesKey = activeCompany ? companyScopedKey(activeCompany.name, "sales-overview-favorites") : "newgl:phase1:pending:sales-overview-favorites";
  const [favoriteIds, setFavoriteIds] = usePersistedJSON<string[]>(favoritesKey, DEFAULT_FAVORITES);
  const favoriteActions = favoriteIds.map((id) => SALES_CREATE_ACTIONS.find((a) => a.id === id)).filter((a): a is CreateAction => Boolean(a));

  function toggleFullScreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast({ variant: "error", title: "Full screen is not available here" }));
  }

  async function handleSaveInvoice(input: CreateInvoiceInput) {
    try {
      await addInvoice(input);
      setShowInvoiceDrawer(false);
      toast({ variant: "success", title: "Invoice created" });
    } catch (err) {
      toast({ variant: "error", title: "Could not create this invoice", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Sales &amp; Get Paid overview</h1>
        <IconButton icon={Maximize} label="Full screen" size="sm" onClick={toggleFullScreen} />
      </div>

      <div className="mb-6 flex items-center gap-3">
        <span className="mr-1 shrink-0 text-base font-semibold text-[var(--color-text-global)]">Create actions</span>
        <PillCarousel>
        {favoriteActions.map((action) =>
          action.disabledReason ? (
            <button
              key={action.label}
              type="button"
              disabled
              title={action.disabledReason}
              className="shrink-0 cursor-not-allowed whitespace-nowrap rounded-full border border-[var(--color-button-border)] px-4 py-1.5 text-sm font-medium text-[var(--color-text-disabled)]"
            >
              {action.label}
            </button>
          ) : (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="shrink-0 whitespace-nowrap rounded-full border border-[var(--color-button-border)] px-4 py-1.5 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-action-standard-subtle-hover)] hover:text-[var(--color-text-global)]"
            >
              {action.label}
            </button>
          )
        )}
        </PillCarousel>
        <button type="button" onClick={() => setShowAllActions(true)} className="shrink-0 text-sm font-medium text-[var(--color-link-action)] hover:underline">
          Show all
        </button>
      </div>

      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--color-text-global)]">Sales &amp; Get Paid at a glance</h2>
        <div className="flex items-center gap-1">
          <div className="relative" ref={customizeRef}>
            <IconButton icon={SlidersHorizontal} label="Customize" size="sm" aria-expanded={customizeOpen} onClick={() => setCustomizeOpen((v) => !v)} />
            {customizeOpen ? (
              <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 text-left shadow-lg">
                <p className="mb-1 text-sm font-semibold text-[var(--color-text-global)]">Show on this page</p>
                {OVERVIEW_CARDS.map((card) => (
                  <label key={card.id} className="flex cursor-pointer items-center gap-2 py-1 text-sm text-[var(--color-text-global)]">
                    <input type="checkbox" checked={showCard(card.id)} onChange={() => setHiddenCards(showCard(card.id) ? [...hiddenCards, card.id] : hiddenCards.filter((id) => id !== card.id))} />
                    {card.label}
                  </label>
                ))}
              </div>
            ) : null}
          </div>
          <IconButton icon={glanceHidden ? Eye : EyeOff} label={glanceHidden ? "Show this section" : "Hide this section"} size="sm" onClick={() => setGlanceHidden((v) => !v)} />
        </div>
      </div>

      {glanceHidden ? null : (
        <>
          {showCard("funnel") ? <div className="mb-4 rounded-lg border border-[var(--color-divider-tertiary)] p-6">
            <div className="mb-6 flex items-center justify-between">
              <p className="text-base uppercase text-[var(--color-text-global)]">Sales &amp; Get Paid funnel</p>
              <DropdownMenu
                items={[{ label: "Last 30 days", onSelect: () => setFunnelRange("30") }]}
                trigger={(props) => (
                  <button type="button" {...props} className="flex items-center gap-2 text-sm text-[var(--color-text-global)]">
                    {funnelRange === "30" ? "Last 30 days" : funnelRange}
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              />
            </div>
            {loading ? (
              <Skeleton className="h-[170px] w-full rounded-lg" />
            ) : (
              <div className="flex items-stretch gap-1 overflow-x-auto">
                <div className="flex min-w-[220px] flex-1 items-center gap-1">
                  <div className="h-full min-h-[170px] flex-1 rounded-lg border border-t-[6px] border-[var(--color-divider-tertiary)] p-4" style={{ borderTopColor: STRIPS.grey }}>
                    <p className="text-base font-semibold text-[var(--color-text-global)]">Create a new payment request</p>
                    <p className="mt-1 text-sm text-[var(--color-text-primary)]">Start getting paid faster</p>
                    <Link href={externalServices.payments ? "/paymentsactivation?p_prioritycode=getpaidonline" : "#"} aria-disabled={!externalServices.payments} title={externalServices.payments ? undefined : OFF_REASON.payments} onClick={(e) => { if (!externalServices.payments) e.preventDefault(); }} className={`mt-1 inline-flex items-center gap-2 text-base text-[var(--color-link-action)] ${externalServices.payments ? "hover:underline" : "cursor-not-allowed opacity-50"}`}>
                      <Gem className="h-4 w-4" aria-hidden="true" />
                      Activate payments
                    </Link>
                    <div className="mt-5">
                      <DropdownMenu
                        align="left"
                        items={[
                          { label: "Create invoice", onSelect: () => router.push("/invoice") },
                          { label: "Create payment link", onSelect: () => setShowPaymentLink(true) }
                        ]}
                        trigger={(props) => (
                          <button type="button" {...props} className="inline-flex items-center gap-2 rounded border border-[var(--color-button-border)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-standard-subtle-hover)]">
                            Request payment
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      />
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-primary)]" aria-hidden="true" />
                </div>
                <FunnelStage label="Not Paid" help="Invoices from the last 30 days that still have a balance." value={formatMoney(funnel.notPaid.total)} strip={STRIPS.light} onDetails={() => router.push("/all-apps/sales-get-paid/sales-transactions?saleType=all&status=open&date=d-30")} />
                <FunnelStage label="Paid" help="Sales receipts and payments received in the last 30 days." value={formatMoney(funnel.paid.total)} strip={STRIPS.mid} badge={funnel.paid.count > 0 ? `${funnel.paid.count} paid` : undefined} onDetails={() => router.push("/all-apps/sales-get-paid/sales-transactions?saleType=all&status=paid&date=d-30")} />
                <FunnelStage label="Deposited" value={formatMoney(funnel.deposited.total)} strip={STRIPS.dark} badge={funnel.deposited.count > 0 ? `${funnel.deposited.count} deposited` : undefined} onDetails={() => { const r = periodRange("last-30", today); router.push(`/fullSearch/txnSearch?TRANSACTION_TYPE=27&START_DATE=${qboDateFromIso(r.from)}&END_DATE=${qboDateFromIso(r.to)}`); }} last />
              </div>
            )}
          </div> : null}

          {showCard("income") ? <div className="mb-4 rounded-lg border border-[var(--color-divider-tertiary)] p-6 lg:w-[70%]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-base uppercase text-[var(--color-text-global)]">
                  Income over time
                  <span title="Paid invoices, by invoice date">
                    <Info className="h-5 w-5" aria-hidden="true" />
                  </span>
                </p>
                <p className="mt-1 text-xs italic text-[var(--color-text-primary)]">Data updated a few seconds ago</p>
              </div>
              <div className="flex items-center gap-6">
                <span className="flex items-center gap-8 text-base text-[var(--color-text-primary)]">
                  Duration:
                  <DropdownMenu
                    items={(Object.keys(DURATION_LABELS) as Array<keyof typeof DURATION_LABELS>).map((key) => ({ label: DURATION_LABELS[key], onSelect: () => setDuration(key) }))}
                    trigger={(props) => (
                      <button type="button" {...props} className="flex items-center gap-2 text-[var(--color-text-primary)]">
                        {DURATION_LABELS[duration]}
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  />
                </span>
                <label className="flex items-center gap-2 text-base text-[var(--color-text-primary)]">
                  Compare to previous year:
                  <button
                    type="button"
                    role="switch"
                    aria-checked={compareToPrevYear}
                    onClick={() => setCompareToPrevYear((v) => !v)}
                    className={`relative h-6 w-11 rounded-full transition-colors ${compareToPrevYear ? "bg-[var(--color-ui-primary)]" : "bg-[#8d9096]"}`}
                  >
                    <span className={`absolute left-0 top-1 h-4 w-4 rounded-full bg-white transition-transform ${compareToPrevYear ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                </label>
              </div>
            </div>

            {loading ? (
              <Skeleton className="mt-4 h-40 w-full rounded" />
            ) : (
              <>
                <p className="mt-6 text-[32px] font-semibold text-[var(--color-text-global)]">
                  {formatMoney(incomeNow)} <span className="text-base font-normal text-[var(--color-text-primary)]">{DURATION_LABELS[duration]}</span>
                </p>
                <p className={`mt-1 text-base ${difference >= 0 ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"}`}>
                  {difference >= 0 ? "↑" : "↓"} {formatMoney(Math.abs(difference))} {difference >= 0 ? "more" : "less"} than {against}
                </p>
                <div className="mt-5 flex gap-4">
                  <div className="flex h-[190px] flex-col justify-between text-right text-sm text-[var(--color-icon-secondary)]">
                    {[1, 0.8, 0.6, 0.4, 0.2, 0].map((fraction) => (
                      <span key={fraction} className="-my-2 leading-4">
                        {formatMoney(barMax * fraction)}
                      </span>
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="relative h-[190px]">
                      {[0, 20, 40, 60, 80, 100].map((line) => (
                        <span key={line} className="absolute inset-x-0 border-t border-[var(--color-divider-tertiary)]" style={{ top: `${line}%` }} aria-hidden="true" />
                      ))}
                      <div className="absolute inset-0 flex items-end gap-[2px]">
                        {bars.map((bar) => (
                          <div key={bar.key} className="flex h-full flex-1 items-end justify-center gap-[2px]" title={`${formatMoney(bar.current)}${compareToPrevYear ? ` (previous year ${formatMoney(bar.previous)})` : ""}`}>
                            {compareToPrevYear ? <span className="w-full max-w-[40px] bg-[#00c040]" style={{ height: `${bar.previous > 0 ? Math.max((bar.previous / barMax) * 100, 1) : 0}%` }} /> : null}
                            <span className="w-full max-w-[40px] bg-[#00866e]" style={{ height: `${bar.current > 0 ? Math.max((bar.current / barMax) * 100, 1) : 0}%` }} />
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-2 flex text-xs text-[var(--color-icon-secondary)]">
                      {bars.map((bar) => (
                        <span key={bar.key} className="flex-1 text-center">
                          {bar.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div> : null}
          {OVERVIEW_CARDS.every((card) => !showCard(card.id)) ? <p className="rounded-lg border border-dashed border-[var(--color-divider-tertiary)] p-6 text-center text-sm">All the cards are hidden. Use Customize to show them again.</p> : null}
        </>
      )}

      {showPaymentLink ? <PaymentLinkDialog onClose={() => setShowPaymentLink(false)} /> : null}
      {showInvoiceDrawer ? (
        <InvoiceFormDrawer customers={customers} productsServices={productsServices} onAddCustomer={addCustomer} onSave={handleSaveInvoice} onClose={() => setShowInvoiceDrawer(false)} />
      ) : null}

      {showAllActions ? (
        <CreateActionsPanel
          groups={actionGroups.map((g) => ({ title: g.title, actions: g.actions.map((x) => ({ id: x.id, label: x.label, disabled: Boolean(SALES_CREATE_ACTIONS.find((a) => a.id === x.id)?.disabledReason) })) }))}
          favoriteIds={favoriteIds}
          onClose={() => setShowAllActions(false)}
          onRun={(id) => { setShowAllActions(false); SALES_CREATE_ACTIONS.find((x) => x.id === id)?.onClick?.(); }}
          onSave={(next) => {
            setFavoriteIds(next);
            setShowAllActions(false);
            toast({ variant: "success", title: "Create actions updated" });
          }}
        />
      ) : null}
    </>
  );
}
