"use client";

import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Eye, EyeOff, Maximize, SlidersHorizontal, ThumbsDown, ThumbsUp, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useBills } from "@/lib/hooks/use-bills";
import { useBillApprovals } from "@/lib/hooks/use-bill-approvals";
import { pendingCount } from "@/lib/bills/approvals";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { DEBIT_NORMAL_CATEGORIES } from "@/modules/accounting/domain/accounting-reports";
import type { SpendEntry } from "@/lib/expenses/spend";
import { localTodayIso } from "@/shared/utils/date";
import type { Account, Transaction } from "@/modules/accounting/domain/models";
import { useRouter } from "next/navigation";
import { PillCarousel } from "@/components/shared/pill-carousel";
import { CreateActionsPanel } from "@/components/shared/create-actions-panel";
import { CREATE_ACTIONS, CreateActionPill, DEFAULT_FAVORITE_ACTION_IDS } from "@/components/expenses-bills/create-actions-drawer";
import { AddWidgetsDrawer } from "@/components/expenses-bills/add-widgets-drawer";
import { WIDGET_ORDER, WidgetShell } from "@/components/expenses-bills/overview-widgets";
import type { WidgetId } from "@/components/expenses-bills/overview-widgets";
import { SpendInsightsWidget, SpendOverTimeWidget } from "@/components/expenses-bills/spend-widgets";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function signedImpact(account: Account, type: "DEBIT" | "CREDIT", amount: number): number {
  if (DEBIT_NORMAL_CATEGORIES.has(account.category)) return type === "DEBIT" ? amount : -amount;
  return type === "CREDIT" ? amount : -amount;
}

type WidgetPrefs = { order: WidgetId[]; hidden: WidgetId[] };
const DEFAULT_WIDGET_PREFS: WidgetPrefs = { order: WIDGET_ORDER, hidden: [] };

const STAGE_CLASS = "h-full min-h-[200px] w-full rounded-lg border border-t-[8px] border-[var(--color-divider-tertiary)] border-t-[var(--color-container-background-accent)] p-5 text-left";

/** One card of the bills funnel. It opens the matching bills, or the setting for an approval step. */
function FunnelStage({ label, help, value, href, onClick, last = false }: { label: string; help?: string; value: string; href?: string; onClick?: () => void; last?: boolean }) {
  const body = (
    <>
      <span className="block text-lg text-[var(--color-text-primary)]">{label}</span>
      <span className="mt-2 block text-lg font-semibold text-[var(--color-text-global)]">{value}</span>
    </>
  );
  const className = `${STAGE_CLASS} flex flex-col justify-start hover:bg-[var(--color-action-passive-subtle-hover)]`;
  return (
    <div className="flex min-w-[150px] flex-1 items-center gap-1">
      {href ? (
        <Link href={href} title={help} className={className}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onClick} title={help} className={className}>
          {body}
        </button>
      )}
      {!last ? <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-primary)]" aria-hidden="true" /> : null}
    </div>
  );
}

// Phase 1: the funnel stages read local-only Bills data; the spend chart
// and spend-insights breakdown read real posted transactions (expense
// postings), same source as Expense Transactions. See
// newgl-specs/plans/qbo-free-features/QBO_FREE_FEATURES_PLAN.md.
export function ExpensesBillsOverviewPage() {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);

  const { items: bills, hydrated: billsHydrated } = useBills();
  const approvals = useBillApprovals();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [txnsLoading, setTxnsLoading] = useState(true);
  useEffect(() => {
    Promise.all([services.transactionService.listTransactions({ status: "POSTED" }), services.accountService.listAccounts()])
      .then(([txns, accts]) => {
        setTransactions(txns);
        setAccounts(accts);
      })
      .finally(() => setTxnsLoading(false));
  }, [services]);
  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const forReviewTotal = useMemo(() => bills.filter((b) => b.status === "DRAFT").reduce((s, b) => s + b.amount, 0), [bills]);
  const unpaidTotal = useMemo(() => bills.filter((b) => b.status === "OPEN").reduce((s, b) => s + b.openBalance, 0), [bills]);
  const paidTotal = useMemo(() => bills.reduce((s, b) => s + b.paidAmount, 0), [bills]);

  // One entry per posted transaction that touches an expense account: what the two spend widgets add up.
  const spend = useMemo<SpendEntry[]>(() => {
    const entries: SpendEntry[] = [];
    for (const txn of transactions) {
      let amount = 0;
      let category = "";
      for (const posting of txn.postings) {
        const account = accountById.get(posting.accountId);
        if (!account || (account.category !== "EXPENSE" && account.category !== "OTHER_EXPENSE")) continue;
        amount += signedImpact(account, posting.type, posting.amount);
        category ||= account.name;
      }
      if (category && amount !== 0) entries.push({ id: txn.id, date: txn.transactionDate, amount, payee: txn.payee ?? "", category });
    }
    return entries;
  }, [transactions, accountById]);
  const today = localTodayIso();
  const [approvalStep, setApprovalStep] = useState<"billApproval" | "paymentApproval" | null>(null);

  // -- Create actions favorites (persisted per company) --
  const favoritesKey = activeCompany ? companyScopedKey(activeCompany.name, "expenses-overview-favorites") : "newgl:phase1:pending:expenses-overview-favorites";
  const [favoriteIds, setFavoriteIds] = usePersistedJSON<string[]>(favoritesKey, DEFAULT_FAVORITE_ACTION_IDS);
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);

  // -- Widget layout/visibility (persisted per company) --
  const widgetsKey = activeCompany ? companyScopedKey(activeCompany.name, "expenses-overview-widgets") : "newgl:phase1:pending:expenses-overview-widgets";
  const [widgetPrefs, setWidgetPrefs] = usePersistedJSON<WidgetPrefs>(widgetsKey, DEFAULT_WIDGET_PREFS);
  const [editMode, setEditMode] = useState(false);
  const [showAddWidgetsDrawer, setShowAddWidgetsDrawer] = useState(false);
  const [glanceHidden, setGlanceHidden] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState(false);
  const dragIdRef = useRef<WidgetId | null>(null);

  function handleWidgetDrop(targetId: WidgetId) {
    const draggedId = dragIdRef.current;
    dragIdRef.current = null;
    if (!draggedId || draggedId === targetId) return;
    setWidgetPrefs((current) => {
      const order = [...current.order];
      const from = order.indexOf(draggedId);
      const to = order.indexOf(targetId);
      if (from === -1 || to === -1) return current;
      order.splice(from, 1);
      order.splice(to, 0, draggedId);
      return { ...current, order };
    });
  }

  function giveFeedback() {
    setFeedbackGiven(true);
    toast({ variant: "success", title: "Thanks for the feedback!" });
  }

  function hideWidget(id: WidgetId) {
    setWidgetPrefs((current) => ({ ...current, hidden: [...current.hidden, id] }));
    toast({ variant: "success", title: "Widget hidden. Use Customize dashboard, then Add widgets, to bring it back." });
  }

  function toggleFullScreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast({ variant: "error", title: "Full screen is not available here" }));
  }

  const openBillIds = bills.filter((b) => b.status === "OPEN").map((b) => b.id);
  const approvalValue = (step: "billApproval" | "paymentApproval", kind: "bill" | "payment") =>
    approvals.settings[step] ? `${pendingCount(approvals.settings, approvals.state, openBillIds, kind)} waiting` : "--";
  const approvalName = approvalStep === "paymentApproval" ? "Payment approval" : "Bill approval";
  const approvalOn = approvalStep ? approvals.settings[approvalStep] : false;

  const visibleOrder = widgetPrefs.order.filter((id) => !widgetPrefs.hidden.includes(id));

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  const favoriteActions = favoriteIds.map((id) => CREATE_ACTIONS.find((a) => a.id === id)).filter((a): a is (typeof CREATE_ACTIONS)[number] => Boolean(a));

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Expenses & Pay Bills overview</h1>
        <IconButton icon={Maximize} label="Full screen" size="sm" onClick={toggleFullScreen} />
      </div>

      <div className="mb-6 flex items-center gap-3">
        <span className="mr-1 shrink-0 text-base font-semibold text-[var(--color-text-global)]">Create actions</span>
        <PillCarousel>
          {favoriteActions.map((action) => (
            <CreateActionPill key={action.id} action={action} />
          ))}
        </PillCarousel>
        <button type="button" onClick={() => setShowCreateDrawer(true)} className="shrink-0 text-sm font-medium text-[var(--color-link-action)] hover:underline">
          Show all
        </button>
      </div>

      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--color-text-global)]">Expenses at a glance</h2>
        {editMode ? (
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowAddWidgetsDrawer(true)}>
              Add widgets
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditMode(false);
                toast({ variant: "success", title: "Dashboard layout saved" });
              }}
            >
              Save
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <IconButton icon={SlidersHorizontal} label="Customize dashboard" size="sm" onClick={() => setEditMode(true)} />
            <IconButton icon={glanceHidden ? Eye : EyeOff} label={glanceHidden ? "Show this section" : "Hide this section"} size="sm" onClick={() => setGlanceHidden((v) => !v)} />
          </div>
        )}
      </div>

      {glanceHidden ? null : (
        <>
          {editMode && !feedbackGiven ? (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-[var(--color-container-background-accent)] px-4 py-2.5">
              <span className="text-sm text-[var(--color-text-primary)]">Are these customization options useful?</span>
              <div className="flex items-center gap-1">
                <IconButton icon={ThumbsUp} label="Yes, useful" size="sm" onClick={giveFeedback} />
                <IconButton icon={ThumbsDown} label="Not useful" size="sm" onClick={giveFeedback} />
              </div>
            </div>
          ) : null}

          {visibleOrder.length === 0 ? (
            <p className="text-sm text-[var(--color-text-disabled)]">
              No widgets to show -- {editMode ? 'use "Add widgets" above to bring one back.' : "turn on customize to add one."}
            </p>
          ) : (
            visibleOrder.map((id) => (
              <WidgetShell key={id} id={id} editMode={editMode} onDragStart={(dragId) => (dragIdRef.current = dragId)} onDrop={handleWidgetDrop}>
                {id === "bills-funnel" ? (
                  <>
                    <p className="text-sm font-semibold uppercase text-[var(--color-text-global)]">Bills funnel</p>
                    <h3 className="mb-6 mt-3 text-xl font-semibold text-[var(--color-text-global)]">Upload bills, review them, and schedule online payments</h3>
                    {!billsHydrated ? (
                      <div className="flex gap-2">
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                          <Skeleton key={i} className="h-[200px] flex-1 rounded-lg" />
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-stretch gap-1 overflow-x-auto">
                        <div className="flex min-w-[190px] flex-1 items-center gap-1">
                          <div className={STAGE_CLASS}>
                            <p className="text-lg font-semibold text-[var(--color-text-global)]">Auto-create bills</p>
                            <p className="mt-2 text-base text-[var(--color-text-primary)]">Create bills by uploading vendor invoices.</p>
                            <Link href="/all-apps/expenses-bills/bills?new=1" className="mt-5 inline-flex items-center gap-2 rounded border border-[var(--color-button-border)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-action-standard-subtle-hover)]">
                              <Upload className="h-4 w-4" aria-hidden="true" />
                              Upload
                            </Link>
                          </div>
                          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-primary)]" aria-hidden="true" />
                        </div>
                        <FunnelStage label="For review" help="Bills waiting for you to review before they're marked unpaid." value={formatMoney(forReviewTotal)} href="/all-apps/expenses-bills/bills?tab=for-review" />
                        <FunnelStage label={approvals.settings.billApproval ? "Bill approval" : "Set up bill approval"} help="Bills must be approved on Pay bills before they can be paid." value={approvalValue("billApproval", "bill")} onClick={() => setApprovalStep("billApproval")} />
                        <FunnelStage label="Unpaid" value={formatMoney(unpaidTotal)} href="/all-apps/expenses-bills/bills?tab=unpaid" />
                        <FunnelStage label={approvals.settings.paymentApproval ? "Payment approval" : "Set up payment approval"} help="Bills need a second approval for payment, after bill approval." value={approvalValue("paymentApproval", "payment")} onClick={() => setApprovalStep("paymentApproval")} />
                        <FunnelStage label="Paid" value={formatMoney(paidTotal)} href="/all-apps/expenses-bills/bills?tab=paid" last />
                      </div>
                    )}
                  </>
                ) : null}

                {id === "spend-over-time" ? (
                  <SpendOverTimeWidget entries={spend} loading={txnsLoading} today={today} onHide={() => hideWidget(id)} onCustomize={() => setEditMode(true)} />
                ) : null}

                {id === "spend-insights" ? (
                  <SpendInsightsWidget entries={spend} loading={txnsLoading} today={today} onHide={() => hideWidget(id)} onCustomize={() => setEditMode(true)} />
                ) : null}
              </WidgetShell>
            ))
          )}
        </>
      )}

      <Modal
        open={approvalStep !== null}
        onClose={() => setApprovalStep(null)}
        size="sm"
        title={approvalName}
        description={approvalStep === "paymentApproval" ? "Bills need a second approval for payment, after bill approval." : "Bills must be approved on Pay bills before they can be paid."}
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setApprovalStep(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (approvalStep) approvals.setStep(approvalStep, !approvalOn);
              setApprovalStep(null);
            }}
          >
            {approvalOn ? "Turn off" : "Turn on"}
          </Button>
        </div>
      </Modal>

      {showCreateDrawer ? (
        <CreateActionsPanel
          groups={[
            { title: "Expenses", actions: CREATE_ACTIONS.filter((a) => a.group === "top").map((a) => ({ id: a.id, label: a.label, disabled: Boolean(a.disabledReason) })) },
            { title: "Vendors", actions: CREATE_ACTIONS.filter((a) => a.group === "vendors").map((a) => ({ id: a.id, label: a.label, disabled: Boolean(a.disabledReason) })) }
          ]}
          favoriteIds={favoriteIds}
          onClose={() => setShowCreateDrawer(false)}
          onRun={(id) => { const action = CREATE_ACTIONS.find((a) => a.id === id); if (!action?.href) return; setShowCreateDrawer(false); router.push(action.href); }}
          onSave={(next) => {
            setFavoriteIds(next);
            setShowCreateDrawer(false);
            toast({ variant: "success", title: "Create actions updated" });
          }}
        />
      ) : null}

      {showAddWidgetsDrawer ? (
        <AddWidgetsDrawer
          hiddenWidgetIds={widgetPrefs.hidden}
          onClose={() => setShowAddWidgetsDrawer(false)}
          onSave={(nextHidden) => {
            setWidgetPrefs((current) => ({ ...current, hidden: nextHidden }));
            setShowAddWidgetsDrawer(false);
          }}
        />
      ) : null}
    </>
  );
}
