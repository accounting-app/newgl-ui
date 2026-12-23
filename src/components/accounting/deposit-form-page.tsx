"use client";

import { localTodayIso } from "@/shared/utils/date";
import { CANNOT_SHOW, formDetails, useSavedTransaction } from "@/lib/hooks/use-saved-transaction";
import { DateField } from "@/components/ui/date-field";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, GripVertical, Trash2 } from "lucide-react";
import { MoreMenu, useTransactionPrint } from "@/components/accounting/transaction-actions";
import { FullScreenFormShell, RT_TOOLBAR_LINK, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { AddAccountModal } from "@/components/bank-register/add-account-modal";
import { Button } from "@/components/ui/button";
import { INPUT_BASE_CLASSES, InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { AttachmentsField } from "@/components/accounting/attachments-field";
import { SuggestField, TagsInput, useUsedDetails } from "@/components/accounting/tags-field";
import { parseTags, tagsToMemo, withDetail, withTags } from "@/lib/accounting/tags";
import { useFormAttachments } from "@/lib/hooks/use-form-attachments";
import { RecurringIntervalRow, RecurringNameRow, useRecurringTemplate } from "@/components/accounting/recurring-template-fields";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { nextAccountCode } from "@/lib/accounting/next-account-code";
import { useCustomers } from "@/lib/hooks/use-customers";
import { UndepositedPanel } from "@/components/accounting/deposit-undeposited-panel";
import { undepositedItems } from "@/lib/accounting/undeposited";
import { usePaymentMethods } from "@/lib/hooks/use-payment-methods";
import { useVendors } from "@/lib/hooks/use-vendors";
import { advanceRecurring, createRecurring, listRecurring, updateRecurring } from "@/lib/services/recurring-service";
import type { RecurringTemplate } from "@/lib/services/recurring-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";

type Line = { id: string; receivedFrom: string; accountId: string; description: string; method: string; refNo: string; amount: string; className: string; fromTxn?: string };

let lineCounter = 0;
const blankLine = (): Line => {
  lineCounter += 1;
  return { id: `deposit-line-${lineCounter}`, receivedFrom: "", accountId: "", description: "", method: "", refNo: "", amount: "", className: "" };
};
const startingLines = () => [blankLine(), blankLine()];

const DEPOSIT_CATEGORIES = new Set<Account["category"]>(["BANK", "OTHER_CURRENT_ASSET"]);
const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";
const PLAIN_BUTTON = "rounded-md border border-[var(--color-button-border)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
// RIGHTTOOL (no number) RightTool-style extra buttons and links on this form
const RT_BUTTON = "rounded-md border border-[var(--color-divider-secondary,var(--color-divider-tertiary))] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const RT_LINK = "text-left text-base font-medium text-[var(--color-link-action)] hover:underline disabled:cursor-not-allowed disabled:opacity-50";
const CELL = "border-l border-dotted border-[var(--color-divider-tertiary)] px-2 py-2";
const CELL_INPUT = `${INPUT_BASE_CLASSES} h-9 rounded px-3 text-sm`;

const OUTLINE_BUTTON = "rounded-md border-2 border-[var(--color-ui-primary)] px-4 py-1.5 font-medium text-[var(--color-ui-primary)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const FOOTER_LINK = "font-medium text-[var(--color-ui-primary)] hover:underline";

const cents = (value: string) => Math.round((Number(value) || 0) * 100);
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

// QBO's full-screen Bank Deposit (/deposit?rtAccountId=...&rt=close).
// rtAccountId is the account receiving the funds. Save posts a real DEPOSIT:
// the account is debited (less any cash back), the cash-back account takes
// the cash back, and each line credits its own account.
export function DepositFormPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const { items: customers } = useCustomers();
  const { items: vendors } = useVendors();
  const methods = usePaymentMethods();
  const attachments = useFormAttachments();
  // "Make recurring" turns this form into a template editor (QBO's "Recurring Bank Deposit").
  const tpl = useRecurringTemplate();
  const [useTplId, setUseTplId] = useState<string | null>(null); // template this form was filled from

  const txnId = params.get("txnId");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [depositId, setDepositId] = useState(params.get("rtAccountId") ?? "");
  const [date, setDate] = useState(() => localTodayIso());
  const [lines, setLines] = useState<Line[]>(startingLines);
  const [open, setOpen] = useState(true);
  // QBO shows lines as plain text; only the one being edited has input boxes.
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [memo, setMemo] = useState("");
  const [tags, setTags] = useState("");
  const [location, setLocation] = useState("");
  const used = useUsedDetails();
  const [cashBackId, setCashBackId] = useState("");
  const [cashBackMemo, setCashBackMemo] = useState("");
  const [cashBackAmount, setCashBackAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountModalFor, setAccountModalFor] = useState<"deposit" | "cashback" | string | null>(null);
  const [methodModalFor, setMethodModalFor] = useState<string | null>(null);
  // Payments waiting in Undeposited Funds (when the company has that account).
  const undepositedAccount = accounts.find((a) => a.name === "Undeposited Funds");
  const [undeposited, setUndeposited] = useState<ReturnType<typeof undepositedItems>>([]);
  useEffect(() => {
    if (!undepositedAccount) return setUndeposited([]);
    let cancelled = false;
    services.transactionService.listTransactions().then((all) => { if (!cancelled) setUndeposited(undepositedItems(all, undepositedAccount.id)); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [services, undepositedAccount]);
  const pickedPayments = new Set(lines.map((l) => l.fromTxn).filter((x): x is string => Boolean(x)));
  // Ticking a payment adds a line for it (into the first empty line); unticking removes that line.
  function togglePayment(item: (typeof undeposited)[number]) {
    setLines((current) => {
      if (current.some((l) => l.fromTxn === item.id)) {
        const rest = current.filter((l) => l.fromTxn !== item.id);
        return rest.length >= 2 ? rest : [...rest, ...Array.from({ length: 2 - rest.length }, blankLine)];
      }
      const line: Line = { ...blankLine(), receivedFrom: item.payee, accountId: undepositedAccount?.id ?? "", description: item.memo, method: item.method, refNo: item.ref, amount: item.amount.toFixed(2), fromTxn: item.id };
      const emptyIndex = current.findIndex((l) => !l.accountId && l.amount === "" && !l.receivedFrom);
      return emptyIndex >= 0 ? current.map((l, i) => (i === emptyIndex ? line : l)) : [...current, line];
    });
  }
  function togglePayments(items: typeof undeposited, on: boolean) {
    for (const item of items) if (on !== pickedPayments.has(item.id)) togglePayment(item);
  }
  const [newMethod, setNewMethod] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  // ?template=<id> fills the form from a saved template; &edit=1 opens it as the template editor, otherwise it is "Use" (saving counts the occurrence as done).
  const templateParam = params.get("template");
  const editParam = params.get("edit") === "1";
  useEffect(() => {
    if (!templateParam) return;
    listRecurring()
      .then((all) => {
        const t = all.find((x) => x.id === templateParam);
        if (!t) return toast({ variant: "error", title: "That recurring template no longer exists" });
        applyTemplate(t);
      })
      .catch(() => toast({ variant: "error", title: "Could not load the recurring template" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateParam]);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  // ?txnId= opens a saved deposit to edit it (the register's "Edit").
  const { loaded, setLoaded, loadError } = useSavedTransaction(txnId, "DEPOSIT", "a deposit", (txn) => {
    const sourceId = txn.sourceAccountId ?? txn.postings.find((p) => p.type === "DEBIT")?.accountId;
    const credits = txn.postings.filter((p) => p.type === "CREDIT");
    const cashBack = txn.postings.filter((p) => p.type === "DEBIT" && p.accountId !== sourceId);
    if (!sourceId || credits.some((p) => p.accountId === sourceId) || cashBack.length > 1) return CANNOT_SHOW;
    setDepositId(sourceId);
    setDate(txn.transactionDate);
    setMemo(txn.memo ?? "");
    setTags(txn.details?.tags ?? "");
    setLocation(txn.details?.location ?? "");
    setCashBackId(cashBack[0]?.accountId ?? "");
    setCashBackAmount(cashBack[0] ? cashBack[0].amount.toFixed(2) : "");
    setCashBackMemo(cashBack[0]?.description ?? "");
    const next: Line[] = credits.map((p, index) => ({
      ...blankLine(),
      receivedFrom: p.details?.name ?? (credits.length === 1 ? txn.payee ?? "" : ""),
      accountId: p.accountId,
      description: p.description ?? "",
      method: p.details?.method ?? "",
      className: p.details?.class ?? "",
      refNo: p.details?.refNo ?? (index === 0 ? txn.referenceNumber ?? "" : ""),
      amount: p.amount.toFixed(2),
      // A copy would pay in the same payments twice, so it doesn't keep the link.
      fromTxn: txn.id === "" ? undefined : p.details?.fromTxn
    }));
    while (next.length < 2) next.push(blankLine());
    setLines(next);
    if (txn.id) void attachments.loadLinked(txn.id).catch(() => toast({ variant: "error", title: "Could not load the attachments" }));
  }, params.get("copyFrom"));
  const savedSourceId = txnId ? loaded?.sourceAccountId ?? loaded?.postings.find((p) => p.type === "DEBIT")?.accountId : undefined;

  const active = useMemo(() => accounts.filter((a) => a.status === "ACTIVE").sort((a, b) => a.name.localeCompare(b.name)), [accounts]);
  const depositAccounts = useMemo(() => active.filter((a) => a.id === savedSourceId || DEPOSIT_CATEGORIES.has(a.category)), [active, savedSourceId]);
  const depositAccount = accounts.find((a) => a.id === depositId);
  useEffect(() => {
    if (txnId || accounts.length === 0 || depositAccount) return;
    if (depositAccounts[0]) setDepositId(depositAccounts[0].id);
  }, [txnId, accounts, depositAccount, depositAccounts]);

  const depositOptions = useMemo(() => depositAccounts.map((a) => ({ value: a.id, label: a.name })), [depositAccounts]);
  const lineAccountOptions = useMemo(() => active.filter((a) => a.id !== depositId).map((a) => ({ value: a.id, label: a.name, rightLabel: ACCOUNT_CATEGORY_LABELS[a.category] })), [active, depositId]);
  const cashBackOptions = useMemo(() => active.filter((a) => a.id !== depositId).map((a) => ({ value: a.id, label: a.name })), [active, depositId]);
  const contactOptions = useMemo(
    () => [...customers.map((c) => ({ value: c.name, label: c.name, rightLabel: "Customer" })), ...vendors.map((v) => ({ value: v.name, label: v.name, rightLabel: "Vendor" }))].sort((a, b) => a.label.localeCompare(b.label)),
    [customers, vendors]
  );
  const nameOptions = [
    ...[...new Set(lines.map((l) => l.receivedFrom).filter((n) => n && !contactOptions.some((o) => o.value === n)))].map((n) => ({ value: n, label: n, rightLabel: "" })),
    ...contactOptions
  ];
  const methodOptions = [
    ...methods.options,
    ...[...new Set(lines.map((l) => l.method).filter((m) => m && !methods.options.some((o) => o.value === m)))].map((m) => ({ value: m, label: m }))
  ];

  const otherFundsCents = lines.reduce((sum, l) => sum + (l.amount === "" ? 0 : cents(l.amount)), 0);
  const cashBackCents = cents(cashBackAmount);
  const totalCents = otherFundsCents - cashBackCents;

  const updateLine = (id: string, patch: Partial<Line>) => setLines((current) => current.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const closePage = () => leaveFormPage(router);
  const printSaved = useTransactionPrint();
  function resetForm() {
    setLines(startingLines());
    setMemo("");
    setTags("");
    setLocation("");
    setCashBackId("");
    setCashBackMemo("");
    setCashBackAmount("");
    attachments.reset();
    setError(null);
  }

  /** Validates the lines and works out the ledger postings; shared by Save and Save template. */
  function buildPostings() {
    if (!depositAccount) return { ok: false as const, error: "Choose the account to deposit to." };
    const used = lines.filter((l) => l.accountId || l.amount !== "");
    if (used.length === 0) return { ok: false as const, error: "Add at least one line with an account and an amount." };
    if (used.some((l) => !l.accountId)) return { ok: false as const, error: "Every line needs an account." };
    if (used.some((l) => cents(l.amount) <= 0)) return { ok: false as const, error: "Every line needs an amount above zero." };
    if (cashBackCents < 0 || cashBackCents > otherFundsCents) return { ok: false as const, error: "Cash back can't be more than the funds being deposited." };
    if (cashBackCents > 0 && !cashBackId) return { ok: false as const, error: "Choose where the cash back goes." };
    const creditAccounts = [...new Set(used.map((l) => l.accountId))];
    const names = [...new Set(used.map((l) => l.receivedFrom).filter(Boolean))];
    return {
      ok: true as const,
      used,
      account: depositAccount,
      payee: names.length === 1 ? names[0] : names.length === 0 ? loaded?.payee : undefined,
      referenceNumber: used.find((l) => l.refNo.trim())?.refNo.trim() || undefined,
      accountLabel: creditAccounts.length > 1 ? "Split" : accounts.find((a) => a.id === creditAccounts[0])?.name ?? "",
      postings: [
        ...(totalCents > 0 ? [{ accountId: depositAccount.id, type: "DEBIT" as const, amount: totalCents / 100 }] : []),
        ...(cashBackCents > 0 ? [{ accountId: cashBackId, type: "DEBIT" as const, amount: cashBackCents / 100, description: cashBackMemo.trim() || undefined }] : []),
        // One line each, so every line keeps its own description, name and method.
        ...used.map((l) => ({
          accountId: l.accountId,
          type: "CREDIT" as const,
          amount: cents(l.amount) / 100,
          description: l.description.trim() || undefined,
          details: formDetails({ name: l.receivedFrom, method: l.method, refNo: l.refNo, class: l.className.trim(), fromTxn: l.fromTxn })
        }))
      ]
    };
  }

  function applyTemplate(t: RecurringTemplate) {
    const f = (t.formState ?? {}) as { depositId?: string; memo?: string; cashBackId?: string; cashBackMemo?: string; cashBackAmount?: string; lines?: Omit<Line, "id">[] };
    if (f.depositId) setDepositId(f.depositId);
    setMemo(f.memo ?? t.payload.memo ?? "");
    setCashBackId(f.cashBackId ?? "");
    setCashBackMemo(f.cashBackMemo ?? "");
    setCashBackAmount(f.cashBackAmount ?? "");
    if (f.lines?.length) {
      const next = f.lines.map((l) => ({ ...blankLine(), ...l }));
      while (next.length < 2) next.push(blankLine());
      setLines(next);
    }
    if (editParam) tpl.load(t);
    else setUseTplId(t.id);
  }

  async function saveTemplate() {
    const head = tpl.buildBody();
    if ("error" in head) return setError(head.error);
    const built = buildPostings();
    if (!built.ok) return setError(built.error);
    const body = {
      ...head,
      payload: { referenceNumber: built.referenceNumber, memo: memo.trim() || undefined, payee: built.payee, accountLabel: built.accountLabel, sourceAccountId: built.account.id, postings: built.postings },
      formState: { depositId: built.account.id, memo, cashBackId, cashBackMemo, cashBackAmount, lines: built.used.map(({ receivedFrom, accountId, description, method, refNo, amount, className }) => ({ receivedFrom, accountId, description, method, refNo, amount, className })) }
    };
    setSaving(true);
    setError(null);
    try {
      if (tpl.id) await updateRecurring(tpl.id, body);
      else await createRecurring({ ...body, kind: "DEPOSIT" });
      toast({ variant: "success", title: "Recurring template saved" });
      closePage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this template.");
    } finally {
      setSaving(false);
    }
  }

  async function save(after: "stay" | "close" | "new") {
    setMenuOpen(false);
    if (!date) return setError("Enter the deposit date.");
    const built = buildPostings();
    if (!built.ok) return setError(built.error);
    setSaving(true);
    setError(null);
    try {
      if (txnId && !loaded) throw new Error(loadError ?? "This transaction is still loading.");
      const body = {
        transactionDate: date,
        referenceNumber: built.referenceNumber,
        memo: memo.trim() || undefined,
        payee: built.payee,
        accountLabel: built.accountLabel,
        sourceAccountId: built.account.id,
        details: withDetail(withTags(loaded?.details, tags), "location", location),
        postings: built.postings
      };
      if (loaded) {
        setLoaded(await services.transactionService.updateTransaction(loaded.id, body));
        await attachments.linkTo(loaded.id).catch(() => toast({ variant: "error", title: "Saved, but the attachments could not be linked" }));
        toast({ variant: "success", title: "Deposit saved" });
        if (after === "new") window.location.assign("/deposit");
        else if (after === "close") closePage();
        else services.accountService.listAccounts().then(setAccounts).catch(() => undefined);
        return;
      }
      const created = await services.transactionService.createTransaction({ ...body, type: "DEPOSIT" });
      await services.transactionService.postTransaction(created.id);
      await attachments.linkTo(created.id).catch(() => toast({ variant: "error", title: "Saved, but the attachments could not be linked" }));
      if (useTplId) await advanceRecurring(useTplId).catch(() => undefined);
      toast({ variant: "success", title: "Deposit saved" });
      if (after === "close") closePage();
      else {
        resetForm();
        services.accountService.listAccounts().then(setAccounts).catch(() => undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this deposit.");
    } finally {
      setSaving(false);
    }
  }

  // RIGHTTOOL #114 Clear Zero Lines Button
  const clearZeroLines = () => setLines((current) => { const kept = current.filter((l) => cents(l.amount) > 0 || l.accountId || l.description); return kept.length >= 2 ? kept : [...kept, ...Array.from({ length: 2 - kept.length }, blankLine)]; });
  function exportCsv() {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? "";
    const rows = [["Received From", "Account", "Description", "Payment Method", "Ref No.", "Amount"], ...lines.filter((l) => l.receivedFrom || l.accountId || l.amount).map((l) => [l.receivedFrom, name(l.accountId), l.description, l.method, l.refNo, l.amount])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(escape).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "deposit-lines.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  // Paste From Excel: Received From, Account, Description, Payment Method, Ref No., Amount (tab or comma separated).
  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      const rows = text.split(/\r?\n/).filter((r) => r.trim()).map((r) => r.split(r.includes("\t") ? "\t" : ","));
      if (rows.length === 0) return toast({ variant: "info", title: "The clipboard is empty" });
      const next = rows.map(([from = "", account = "", description = "", method = "", refNo = "", amount = ""]) => ({
        ...blankLine(),
        receivedFrom: from.trim(),
        accountId: active.find((a) => a.name.toLowerCase() === account.trim().toLowerCase())?.id ?? "",
        description: description.trim(),
        method: method.trim(),
        refNo: refNo.trim(),
        amount: amount.replace(/[$,]/g, "").trim()
      }));
      while (next.length < 2) next.push(blankLine());
      setLines(next);
    } catch {
      toast({ variant: "error", title: "Couldn't read the clipboard", description: "Allow clipboard access and try again." });
    }
  }
  function addMethod() {
    const name = newMethod.trim();
    if (!name) return;
    methods.add(name);
    if (methodModalFor) updateLine(methodModalFor, { method: name });
    setNewMethod("");
    setMethodModalFor(null);
  }

  const toolbar = tpl.active ? null : (
    <button type="button" onClick={exportCsv} className={`${RT_TOOLBAR_LINK} mr-2`}>Export To CSV</button>
  );

  const footer = tpl.active ? (
    <>
      <div className="flex items-center gap-6">
        <button type="button" onClick={closePage} className="text-base font-medium text-[var(--color-text-global)] hover:underline">Cancel</button>
        <button type="button" onClick={resetForm} className="text-base font-medium text-[var(--color-text-global)] hover:underline">Clear</button>
      </div>
      <button type="button" onClick={() => { tpl.cancel(); setError(null); }} className="text-base text-[var(--color-text-global)] hover:underline">Cancel make recurring</button>
      <Button className="!rounded-md" disabled={saving} onClick={() => void saveTemplate()}>{saving ? "Saving..." : "Save template"}</Button>
    </>
  ) : (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-6 text-base">
      <button type="button" onClick={closePage} className={`${OUTLINE_BUTTON} mr-8`}>Cancel</button>
      {txnId ? null : <button type="button" onClick={resetForm} className={FOOTER_LINK}>Clear</button>}
      <button type="button" onClick={() => void printSaved(loaded)} className={FOOTER_LINK}>Print</button>
      <button type="button" onClick={() => tpl.start(date)} className={FOOTER_LINK}>Make recurring</button>
      {/* RIGHTTOOL #105 Copy Deposit Button */}
      <button type="button" disabled={!loaded} title={loaded ? "Open a copy of this deposit" : "Save the deposit first, then copy it"} onClick={() => loaded && router.push(`/deposit?copyFrom=${encodeURIComponent(loaded.id)}`)} className={`${FOOTER_LINK} disabled:cursor-not-allowed disabled:opacity-50`}>Copy</button>
      <MoreMenu transaction={loaded} onRemoved={closePage} className={FOOTER_LINK} />
      <div ref={menuRef} className="relative ml-6 inline-flex">
        <Button variant="primary" className="!rounded-l-md !rounded-r-none" disabled={saving || Boolean(txnId && !loaded)} onClick={() => void save(txnId ? "new" : "stay")}>{saving ? "Saving..." : "Save and new"}</Button>
        <Button variant="primary" className="!rounded-l-none !rounded-r-md border-l border-l-white/30 !min-w-0 px-2" aria-label="More save options" disabled={saving || Boolean(txnId && !loaded)} onClick={() => setMenuOpen((v) => !v)}>
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </Button>
        {menuOpen ? (
          <div className="absolute bottom-full right-0 mb-1 w-44 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
            <button type="button" onClick={() => void save("close")} className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">Save and close</button>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <FullScreenFormShell title={<>Bank Deposit {loaded?.reconcileStatus === "R" ? <span className="text-lg text-[var(--color-negative)]">(Reconciled)</span> : null}</>} onClose={closePage} toolbar={toolbar} footer={footer} hideSettings toolbarFirst>
      <div className="px-6 pb-8 pt-5">
        {tpl.active ? (
          <div className="pb-6">
            <p className="mb-3 text-sm font-semibold text-[var(--color-text-global)]">Recurring Bank Deposit</p>
            <RecurringNameRow tpl={tpl} />
            <div className="border-b border-[var(--color-divider-tertiary)] py-5">
            <div className="w-[320px]">
              <span className={LABEL}>Account</span>
              <Select value={depositId} onChange={setDepositId} options={depositOptions} placeholder="Select account" allowCustomValue={false} onAddNew={() => setAccountModalFor("deposit")} addNewLabel="+ Add new" />
            </div>
            </div>
            <RecurringIntervalRow tpl={tpl} />
          </div>
        ) : (
        <div className="flex flex-wrap items-start justify-between gap-6 pb-6">
          <div className="flex flex-wrap items-start gap-6">
            <div className="w-[320px]">
              <span className={LABEL}>Account</span>
              <Select value={depositId} onChange={setDepositId} options={depositOptions} placeholder="Select account" allowCustomValue={false} onAddNew={() => setAccountModalFor("deposit")} addNewLabel="+ Add new" />
            </div>
            {depositAccount ? (
              <p className="self-center pt-5 text-sm"><strong className="text-[var(--color-text-global)]">Balance</strong> {money(depositAccount.currentBalance)}</p>
            ) : null}
            <div>
              <label className={LABEL} htmlFor="deposit-date">Date</label>
              <DateField id="deposit-date" value={date} onChange={setDate} className="w-[240px]" />
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase text-[var(--color-text-global)]">Amount</p>
            <p className="text-5xl font-semibold text-[var(--color-text-global)]">{money(totalCents / 100)}</p>
          </div>
        </div>
        )}
        {undepositedAccount && !txnId ? <UndepositedPanel items={undeposited} methods={methods.options.map((o) => o.value)} selectedIds={pickedPayments} onToggle={togglePayment} onToggleAll={togglePayments} /> : null}
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mb-3 flex items-center gap-3 text-2xl font-semibold text-[var(--color-text-global)]">
          {open ? <ChevronDown className="h-6 w-6" aria-hidden="true" /> : <ChevronUp className="h-6 w-6" aria-hidden="true" />}
          Add funds to this deposit
        </button>

        {open ? (
          <section>
            <table className="w-full table-fixed border-collapse text-sm">
              <colgroup>
                <col className="w-6" />
                <col className="w-10" />
                <col className="w-[16%]" />
                <col className="w-[16%]" />
                <col />
                <col className="w-[15%]" />
                <col className="w-[11%]" />
                <col className="w-[12%]" />
                <col className="w-[10%]" />
                <col className="w-12" />
              </colgroup>
              <thead>
                <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase text-[var(--color-text-global)]">
                  <th aria-hidden="true" />
                  <th className="px-2 py-3 text-center">#</th>
                  <th className="px-2 py-3">Received from</th>
                  <th className={`${CELL} py-3`}>Account</th>
                  <th className={`${CELL} py-3`}>Description</th>
                  <th className={`${CELL} py-3`}>Payment method</th>
                  <th className={`${CELL} py-3`}>Ref no.</th>
                  <th className={`${CELL} py-3 text-right`}>Amount</th>
                  <th className={`${CELL} py-3`}>Class</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={line.id} onClick={() => setActiveLineId(line.id)} onFocus={() => setActiveLineId(line.id)} className="h-[53px] border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                    <td className="text-[var(--color-icon-muted)]"><GripVertical className="h-4 w-4" aria-hidden="true" /></td>
                    <td className="px-2 py-2 text-center">{index + 1}</td>
                    <td className="px-2 py-2">{activeLineId === line.id ? <Select value={line.receivedFrom} onChange={(v) => updateLine(line.id, { receivedFrom: v })} options={nameOptions} placeholder="" allowCustomValue={false} /> : <button type="button" aria-label={`Line ${index + 1} received from`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{line.receivedFrom}</button>}</td>
                    <td className={CELL}>{activeLineId === line.id ? <Select value={line.accountId} onChange={(v) => updateLine(line.id, { accountId: v })} options={lineAccountOptions} placeholder="" allowCustomValue={false} /> : <button type="button" aria-label={`Line ${index + 1} account`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{accounts.find((a) => a.id === line.accountId)?.name}</button>}</td>
                    <td className={CELL}>{activeLineId === line.id ? <input value={line.description} onChange={(event) => updateLine(line.id, { description: event.target.value })} aria-label={`Line ${index + 1} description`} className={CELL_INPUT} /> : <button type="button" aria-label={`Line ${index + 1} description`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{line.description}</button>}</td>
                    <td className={CELL}>{activeLineId === line.id ? <Select value={line.method} onChange={(v) => updateLine(line.id, { method: v })} options={methodOptions} placeholder="" allowCustomValue={false} onAddNew={() => setMethodModalFor(line.id)} addNewLabel="+ Add new" /> : <button type="button" aria-label={`Line ${index + 1} payment method`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{line.method}</button>}</td>
                    <td className={CELL}>{activeLineId === line.id ? <input value={line.refNo} onChange={(event) => updateLine(line.id, { refNo: event.target.value })} aria-label={`Line ${index + 1} ref no.`} className={CELL_INPUT} /> : <button type="button" aria-label={`Line ${index + 1} ref no.`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{line.refNo}</button>}</td>
                    <td className={CELL}>{activeLineId === line.id ? <input type="number" min="0" step="0.01" value={line.amount} onChange={(event) => updateLine(line.id, { amount: event.target.value })} aria-label={`Line ${index + 1} amount`} className={`${CELL_INPUT} text-right`} /> : <button type="button" aria-label={`Line ${index + 1} amount`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-right">{line.amount === "" ? "" : money(cents(line.amount) / 100)}</button>}</td>
                    <td className={CELL}><input list="deposit-classes" value={line.className} onChange={(event) => updateLine(line.id, { className: event.target.value })} aria-label={`Line ${index + 1} class`} className={CELL_INPUT} /></td>
                    <td className="px-1 text-center">
                      <button type="button" aria-label="Delete line" onClick={() => setLines((current) => (current.length > 1 ? current.filter((l) => l.id !== line.id) : [blankLine()]))} className="text-[var(--color-text-global)] hover:text-[var(--color-negative)]"><Trash2 className="h-5 w-5" aria-hidden="true" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={PLAIN_BUTTON} onClick={() => setLines((current) => [...current, blankLine(), blankLine()])}>Add lines</button>
                <button type="button" className={PLAIN_BUTTON} onClick={() => setLines(startingLines())}>Clear all lines</button>
                <button type="button" className={RT_BUTTON} onClick={exportCsv}>Export CSV</button>
                <button type="button" className={RT_BUTTON} onClick={() => void pasteFromClipboard()}>Paste From Excel</button>
                <button type="button" className={RT_BUTTON} onClick={clearZeroLines}>Clear 0 Value Lines</button>
              </div>
              <p className="text-sm"><strong className="mr-6 text-[var(--color-text-global)]">Other funds total</strong>{money(otherFundsCents / 100)}</p>
            </div>
          </section>
        ) : null}

        <div className="mt-8 flex flex-wrap items-start justify-between gap-8">
          <div className="w-[520px] max-w-full space-y-8">
            <div className="w-[320px] max-w-full"><TagsInput id="deposit-tags" value={tags} onChange={setTags} suggestions={used.tags} /></div>
            <div className="w-[240px] max-w-full"><SuggestField id="deposit-location" label="Location" value={location} onChange={setLocation} suggestions={used.locations} /></div>
            <datalist id="deposit-classes">{used.classes.map((c) => <option key={c} value={c} />)}</datalist>
            <div>
              <label className={LABEL} htmlFor="deposit-memo">Memo</label>
              <textarea id="deposit-memo" value={memo} onChange={(event) => setMemo(event.target.value)} className={`${INPUT_BASE_CLASSES} h-40 resize-y rounded px-3 py-2 text-sm`} />
              <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
                <button type="button" className={RT_LINK} onClick={() => { const names = [...new Set(lines.map((l) => l.receivedFrom).filter(Boolean))]; if (names.length) setMemo((m) => (m ? `${m} ${names.join(", ")}` : names.join(", "))); }}>Copy Names To Memo</button>
                <button type="button" className={`${RT_LINK} text-right`} disabled={parseTags(tags).length === 0} onClick={() => setMemo(tagsToMemo(memo, parseTags(tags)))}>Copy Tags To Memo</button>
                <button type="button" className={RT_LINK} onClick={() => setMemo(lines.map((l) => l.description.trim()).filter(Boolean).join("; "))}>Copy Descriptions To Memo</button>
                <span />
                <button type="button" className={RT_LINK} onClick={() => setLines((current) => current.map((l) => ({ ...l, description: memo })))}>Copy Memo to Descriptions</button>
              </div>
            </div>
            <AttachmentsField attachments={attachments} formLabel="Bank Deposit" />
          </div>
          <div className="w-[720px] max-w-full">
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-[240px]">
                <span className={LABEL}>Cash back goes to</span>
                <Select value={cashBackId} onChange={setCashBackId} options={cashBackOptions} placeholder="" allowCustomValue={false} onAddNew={() => setAccountModalFor("cashback")} addNewLabel="+ Add new" />
              </div>
              <div className="min-w-[160px] flex-1">
                <label className={LABEL} htmlFor="deposit-cb-memo">Cash back memo</label>
                <InputField id="deposit-cb-memo" value={cashBackMemo} onChange={(event) => setCashBackMemo(event.target.value)} />
              </div>
              <div className="w-[190px]">
                <label className={LABEL} htmlFor="deposit-cb-amount">Cash back amount</label>
                <InputField id="deposit-cb-amount" type="number" min="0" step="0.01" value={cashBackAmount} onChange={(event) => setCashBackAmount(event.target.value)} className="text-right" />
              </div>
            </div>
            <p className="mt-8 flex justify-end gap-24 text-lg"><strong className="text-[var(--color-text-global)]">Total</strong><span className="text-[var(--color-text-global)]">{money(totalCents / 100)}</span></p>
          </div>
        </div>
        {error ?? loadError ? <p className="mt-3 text-sm text-[var(--color-negative)]" role="alert">{error ?? loadError}</p> : null}
        <p className="mt-6 text-center"><a href="https://www.intuit.com/privacy/" target="_blank" rel="noreferrer" className="text-[var(--color-link-action)] hover:underline">Privacy</a></p>
      </div>

      <AddAccountModal
        open={accountModalFor !== null}
        accounts={accounts}
        onClose={() => setAccountModalFor(null)}
        onSave={async (input) => {
          const created = await services.accountService.createAccount({ code: nextAccountCode(accounts), name: input.name, category: input.category, subtype: input.subtype, currency: "USD", openingBalance: input.openingBalance });
          setAccounts(await services.accountService.listAccounts());
          if (accountModalFor === "deposit") setDepositId(created.id);
          else if (accountModalFor === "cashback") setCashBackId(created.id);
          return created;
        }}
      />
      <Modal open={methodModalFor !== null} onClose={() => setMethodModalFor(null)} title="New payment method" size="sm">
        <InputField value={newMethod} onChange={(event) => setNewMethod(event.target.value)} placeholder="Payment method name" aria-label="Payment method name" autoFocus onKeyDown={(event) => event.key === "Enter" && addMethod()} />
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setMethodModalFor(null)}>Cancel</Button>
          <Button onClick={addMethod} disabled={!newMethod.trim()}>Save</Button>
        </div>
      </Modal>
    </FullScreenFormShell>
  );
}
