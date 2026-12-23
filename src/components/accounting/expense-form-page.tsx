"use client";

import { COPY_TO_KEYS } from "@/lib/accounting/document-lines";
import { OrderChecksLink } from "@/components/accounting/order-checks-link";
import { useSavePayee } from "@/lib/hooks/use-save-payee";
import { localTodayIso } from "@/shared/utils/date";
import { nextCheckNumber } from "@/lib/accounting/next-check-number";
import { formDetails } from "@/lib/hooks/use-saved-transaction";
import { DateField } from "@/components/ui/date-field";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, ClipboardPaste, Copy, GripVertical, Plus, Settings, SquareArrowOutUpRight, Trash2, X } from "lucide-react";
import { MoreMenu, useTransactionPrint } from "@/components/accounting/transaction-actions";
import { FullScreenFormShell, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { ExpensePasteModal } from "@/components/accounting/expense-paste-modal";
import type { PastedLine } from "@/components/accounting/expense-paste-modal";
import { AddAccountModal } from "@/components/bank-register/add-account-modal";
import { PayeeSideModal } from "@/components/bank-register/payee-side-modal";
import { Button } from "@/components/ui/button";
import { allocateCost } from "@/lib/accounting/adjustments";
import { INPUT_BASE_CLASSES, InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { AttachmentsField } from "@/components/accounting/attachments-field";
import { SuggestField, TagsInput, useUsedDetails } from "@/components/accounting/tags-field";
import { parseTags, tagsToMemo } from "@/lib/accounting/tags";
import { useFormAttachments } from "@/lib/hooks/use-form-attachments";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { nextAccountCode } from "@/lib/accounting/next-account-code";
import { useCustomers } from "@/lib/hooks/use-customers";
import { useVendors } from "@/lib/hooks/use-vendors";
import { advanceRecurring, createRecurring, listRecurring, updateRecurring } from "@/lib/services/recurring-service";
import type { RecurringTemplate } from "@/lib/services/recurring-service";
import { RecurringIntervalRow, RecurringNameRow, useRecurringTemplate } from "@/components/accounting/recurring-template-fields";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";
import { LocationJeDialog } from "@/components/accounting/location-je-dialog";
import { DOCUMENT_KINDS, documentCopyKey } from "@/lib/documents/kinds";
import type { DocumentKind } from "@/lib/services/documents-service";

type Line = { id: string; categoryAccountId: string; description: string; amount: string; className: string };

let lineCounter = 0;
const blankLine = (): Line => {
  lineCounter += 1;
  return { id: `expense-line-${lineCounter}`, categoryAccountId: "", description: "", amount: "", className: "" };
};
const startingLines = () => [blankLine(), blankLine(), blankLine(), blankLine()];

// QBO's built-in payment methods; "+ Add new" adds your own (kept in this browser).
const DEFAULT_METHODS = ["ACH", "Cash", "Check", "Credit Card"];
const METHODS_KEY = "newgl:payment-methods:v1";
// Accounts you can pay an expense from: bank, card, and other current asset/liability accounts.
const PAYMENT_CATEGORIES = new Set<Account["category"]>(["BANK", "CREDIT_CARD", "OTHER_CURRENT_ASSET", "OTHER_CURRENT_LIABILITY"]);
const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";
// RIGHTTOOL (no number) RightTool-style extra buttons and links on this form
const RT_BUTTON = "rounded-md border border-[var(--color-divider-secondary,var(--color-divider-tertiary))] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const PLAIN_BUTTON = "rounded-md border border-[var(--color-button-border)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
// Transaction types the "Copy options" panel can copy this expense into (QBO's list).
const COPY_TARGETS = ["Bill", "Check", "Credit Card Credit", "Credit Memo", "Delayed Charge", "Delayed Credit", "Estimate", "Expense", "Invoice", "Journal Entry", "Purchase Order", "Refund Receipt", "Sales Order", "Sales Receipt", "Vendor Credit"];
const COPY_KEY = "newgl:expense-copy:v1";
const COLUMNS_KEY = "newgl:expense-columns:v1";
const TAGS_KEY = "newgl:expense-use-tags:v1";
type Columns = { description: boolean; amount: boolean; class: boolean };
const COPY_ICON_BUTTON = "flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const CHECKBOX = "h-5 w-5 cursor-pointer rounded accent-[var(--color-ui-primary)] disabled:cursor-not-allowed";
const RT_LINK = "text-left text-sm font-semibold text-[var(--color-link-action)] hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline";

const OUTLINE_BUTTON = "rounded-md border-2 border-[var(--color-ui-primary)] px-4 py-1.5 font-medium text-[var(--color-ui-primary)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const FOOTER_LINK = "font-medium text-[var(--color-ui-primary)] hover:underline";

const cents = (value: string) => Math.round((Number(value) || 0) * 100);
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

// QBO's full-screen Expense form (/expense?rtAccountId=...&rt=close). The
// payment account comes from rtAccountId, so "+ Expense" on a bank screen opens
// it already pointing at that account. `rt=close` is RightTool's flag that this
// page was opened from a list: Save and close / Cancel / X return there.
// Save posts a real expense (category lines debit, the payment account credits).
export function ExpenseFormPage({ kind = "expense" }: { kind?: "expense" | "check" }) {
  const isCheck = kind === "check";
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const { items: vendors } = useVendors();
  const { items: customers } = useCustomers();
  const { savePayee } = useSavePayee();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [payee, setPayee] = useState("");
  const [paymentAccountId, setPaymentAccountId] = useState(params.get("rtAccountId") ?? "");
  const [date, setDate] = useState(() => localTodayIso());
  const [method, setMethod] = useState("");
  const [checkNo, setCheckNo] = useState("1");
  const [printLater, setPrintLater] = useState(false);
  const [mailing, setMailing] = useState("");
  // "Make recurring" turns this form into a template editor (QBO's "Recurring Expense").
  const tpl = useRecurringTemplate();
  const [useTplId, setUseTplId] = useState<string | null>(null); // template this form was filled from
  const [refNo, setRefNo] = useState("");
  const [lines, setLines] = useState<Line[]>(startingLines);
  const [memo, setMemo] = useState("");
  const [tags, setTags] = useState("");
  const [location, setLocation] = useState("");
  const used = useUsedDetails();
  // The chevron under the header folds it away to give the lines more room.
  const [headerOpen, setHeaderOpen] = useState(true);
  // QBO shows lines as plain text; only the one being edited has input boxes.
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payeeModalOpen, setPayeeModalOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [customMethods, setCustomMethods] = useState<string[]>([]);
  const [methodModalOpen, setMethodModalOpen] = useState(false);
  const [newMethod, setNewMethod] = useState("");
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const attachments = useFormAttachments();
  // ?txnId=<id> opens a saved Expense/Check to edit it (the register's "Edit").
  const txnId = params.get("txnId");
  const [loaded, setLoaded] = useState<Transaction | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const saveMenuRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<"copy" | "settings" | null>(null);
  const [locationJeOpen, setLocationJeOpen] = useState(false);
  const [copyTarget, setCopyTarget] = useState("");
  const [copyCardOpen, setCopyCardOpen] = useState(true);
  const [columns, setColumns] = useState<Columns>({ description: true, amount: true, class: false });
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [useTags, setUseTags] = useState(true);
  const columnsRef = useRef<HTMLDivElement>(null);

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
    try {
      const stored = JSON.parse(window.localStorage.getItem(METHODS_KEY) ?? "[]");
      if (Array.isArray(stored)) setCustomMethods(stored.filter((m): m is string => typeof m === "string"));
    } catch {
      // storage unavailable: only the built-in methods
    }
  }, []);

  useEffect(() => {
    try {
      const cols = JSON.parse(window.localStorage.getItem(COLUMNS_KEY) ?? "null");
      if (cols && typeof cols === "object") setColumns({ description: cols.description !== false, amount: cols.amount !== false, class: cols.class === true });
      setUseTags(window.localStorage.getItem(TAGS_KEY) !== "0");
      // A "Copy to Expense" from another tab leaves the draft here; take it once.
      if (params.get("copy") === "1") {
        const draft = JSON.parse(window.localStorage.getItem(COPY_KEY) ?? "null");
        window.localStorage.removeItem(COPY_KEY);
        if (draft) {
          setPayee(draft.payee ?? "");
          setMethod(draft.method ?? "");
          setMemo(draft.memo ?? "");
          if (Array.isArray(draft.lines) && draft.lines.length > 0) {
            const next = draft.lines.map((l: Omit<Line, "id">) => ({ ...blankLine(), categoryAccountId: l.categoryAccountId ?? "", description: l.description ?? "", amount: l.amount ?? "" }));
            while (next.length < 4) next.push(blankLine());
            setLines(next);
          }
        }
      }
    } catch {
      // storage unavailable: defaults
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!columnsOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!columnsRef.current?.contains(event.target as Node)) setColumnsOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [columnsOpen]);

  useEffect(() => {
    if (!panel) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setPanel(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel]);

  useEffect(() => {
    if (!saveMenuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!saveMenuRef.current?.contains(event.target as Node)) setSaveMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [saveMenuOpen]);

  // A copy keeps the original's paying account in the list, as editing it does, even if it is not a usual payment account.
  const [copiedSourceId, setCopiedSourceId] = useState<string | undefined>(undefined);
  const savedSourceId = loaded?.sourceAccountId ?? copiedSourceId;
  const paymentAccounts = useMemo(() => accounts.filter((a) => a.id === savedSourceId || (isCheck ? a.category === "BANK" : PAYMENT_CATEGORIES.has(a.category))).sort((a, b) => a.name.localeCompare(b.name)), [accounts, isCheck, savedSourceId]);
  const methodOptions = useMemo(() => [...new Set([...DEFAULT_METHODS, ...customMethods, ...(method ? [method] : [])])].sort((a, b) => a.localeCompare(b)).map((m) => ({ value: m, label: m })), [customMethods, method]);
  const payeeRecord = useMemo(() => vendors.find((v) => v.name === payee) ?? customers.find((c) => c.name === payee), [vendors, customers, payee]);
  const paymentAccount = accounts.find((a) => a.id === paymentAccountId);
  useEffect(() => {
    // A saved check keeps its own address until the payee is changed.
    if (!isCheck || (params.get("txnId") && (!loaded || (payee === (loaded.payee ?? "") && loaded.details?.mailing)))) return;
    setMailing([payeeRecord?.name, payeeRecord?.address].filter(Boolean).join("\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheck, payeeRecord]);
  const checkNoTyped = useRef(false);
  useEffect(() => {
    if (!isCheck || params.get("txnId") || !paymentAccountId) return;
    let cancelled = false;
    services.registerService
      .listRegisterEntries(paymentAccountId)
      .then((entries) => {
        if (!cancelled && !checkNoTyped.current) setCheckNo(nextCheckNumber(entries));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheck, paymentAccountId]);
  // If no (or an unknown) rtAccountId came in, default to the first bank/card account once loaded.
  useEffect(() => {
    // Never swap in a default while editing: it would silently move the transaction.
    if (params.get("txnId") || accounts.length === 0 || paymentAccount) return;
    if (paymentAccounts[0]) setPaymentAccountId(paymentAccounts[0].id);
  }, [accounts, paymentAccount, paymentAccounts]);

  const paymentOptions = useMemo(() => paymentAccounts.map((a) => ({ value: a.id, label: a.name, rightLabel: ACCOUNT_CATEGORY_LABELS[a.category] })), [paymentAccounts]);
  const categoryOptions = useMemo(
    () => accounts.filter((a) => a.id !== paymentAccountId).map((a) => ({ value: a.id, label: a.name, rightLabel: ACCOUNT_CATEGORY_LABELS[a.category] })),
    [accounts, paymentAccountId]
  );
  const payeeOptions = useMemo(() => {
    const contacts = [
      ...vendors.map((v) => ({ value: v.name, label: v.name, rightLabel: "Vendor" })),
      ...customers.map((c) => ({ value: c.name, label: c.name, rightLabel: "Customer" }))
    ];
    return payee && !contacts.some((c) => c.value === payee) ? [{ value: payee, label: payee, rightLabel: "" }, ...contacts] : contacts;
  }, [vendors, customers, payee]);
  const totalCents = lines.reduce((sum, l) => sum + cents(l.amount), 0);
  const categoryName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "";

  const closePage = () => leaveFormPage(router);
  const printSaved = useTransactionPrint();

  useEffect(() => {
    // ?copyFrom=<id> fills the form from a saved one but leaves it a new transaction (dated today, no number).
    const copyFrom = params.get("copyFrom");
    const sourceId = txnId ?? copyFrom;
    if (!sourceId) return;
    let cancelled = false;
    services.transactionService
      .getTransactionById(sourceId)
      .then((txn) => {
        if (cancelled) return;
        if (txn.type !== (isCheck ? "CHECK" : "EXPENSE")) return setLoadError(`This transaction isn't ${isCheck ? "a check" : "an expense"}.`);
        // The paying account is the source; every other line must be a debit for this form to show it.
        const sourceId = txn.sourceAccountId ?? txn.postings.find((p) => p.type === "CREDIT")?.accountId;
        const categoryLines = txn.postings.filter((p) => !(p.accountId === sourceId && p.type === "CREDIT"));
        if (!sourceId || categoryLines.length !== txn.postings.length - 1 || categoryLines.some((p) => p.type !== "DEBIT")) {
          return setLoadError("This transaction has lines this form can't show. Edit it from the register or as a journal entry.");
        }
        if (!txnId) setCopiedSourceId(sourceId);
        if (txnId) {
          setLoaded({ ...txn, sourceAccountId: sourceId });
          void attachments.loadLinked(txn.id).catch(() => toast({ variant: "error", title: "Could not load the attachments" }));
        }
        setPaymentAccountId(sourceId);
        setPayee(txn.payee ?? "");
        if (txnId) setDate(txn.transactionDate);
        setMethod(txn.paymentMethod ?? "");
        if (txnId) {
          if (isCheck) setCheckNo(txn.referenceNumber ?? "");
          else setRefNo(txn.referenceNumber ?? "");
        }
        setMemo(txn.memo ?? "");
        setTags(txn.details?.tags ?? "");
        setLocation(txn.details?.location ?? "");
        setMailing(txn.details?.mailing ?? "");
        setPrintLater(txn.details?.printLater === "1");
        const next = categoryLines.map((p) => ({ ...blankLine(), categoryAccountId: p.accountId, description: p.description ?? "", amount: p.amount.toFixed(2), className: p.details?.class ?? "" }));
        if (next.some((l) => l.className)) setColumns((c) => ({ ...c, class: true }));
        while (next.length < 2) next.push(blankLine());
        setLines(next);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load this transaction.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txnId]);

  function resetForm() {
    setPayee("");
    setMethod("");
    setRefNo("");
    setPrintLater(false);
    setLines(startingLines());
    setMemo("");
    setTags("");
    setLocation("");
    attachments.reset();
    setError(null);
  }

  const updateLine = (id: string, patch: Partial<Line>) => setLines((current) => current.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  async function save(after: "stay" | "close" | "new") {
    setSaveMenuOpen(false);
    if (!paymentAccount) return setError("Choose the payment account.");
    if (!date) return setError("Enter the payment date.");
    const used = lines.filter((l) => l.categoryAccountId || cents(l.amount) > 0);
    if (used.length === 0) return setError("Add at least one line with a category and an amount.");
    if (used.some((l) => !l.categoryAccountId)) return setError("Every line with an amount needs a category.");
    if (used.some((l) => cents(l.amount) <= 0)) return setError("Every line needs an amount above zero.");
    setSaving(true);
    setError(null);
    try {
      const total = totalCents / 100;
      if (txnId && !loaded) throw new Error(loadError ?? "This transaction is still loading.");
      const body = {
        paymentMethod: method || undefined,
        details: formDetails({ ...(isCheck ? { mailing, printLater: printLater ? "1" : "" } : {}), tags: useTags ? parseTags(tags).join(", ") : "", location }),
        transactionDate: date,
        referenceNumber: (isCheck ? checkNo : refNo).trim() || undefined,
        memo: memo.trim() || undefined,
        payee: payee.trim() || undefined,
        accountLabel: used.length > 1 ? "Split" : categoryName(used[0].categoryAccountId),
        sourceAccountId: paymentAccount.id,
        postings: [
          ...used.map((l) => ({ accountId: l.categoryAccountId, type: "DEBIT" as const, amount: cents(l.amount) / 100, description: l.description.trim() || undefined, details: formDetails({ class: l.className }) })),
          { accountId: paymentAccount.id, type: "CREDIT" as const, amount: total }
        ]
      };
      if (loaded) {
        const saved = await services.transactionService.updateTransaction(loaded.id, { ...body, dueDate: loaded.dueDate });
        setLoaded({ ...saved, sourceAccountId: paymentAccount.id });
        await attachments.linkTo(saved.id).catch(() => toast({ variant: "error", title: "Saved, but the attachments could not be linked" }));
        await attachments.loadLinked(saved.id).catch(() => undefined);
        toast({ variant: "success", title: isCheck ? "Check saved" : "Expense saved" });
        if (after === "close") closePage();
        else if (after === "new") window.location.assign(isCheck ? "/check" : "/expense");
        else services.accountService.listAccounts().then(setAccounts).catch(() => undefined);
        return;
      }
      const created = await services.transactionService.createTransaction({ ...body, type: isCheck ? "CHECK" : "EXPENSE" });
      await services.transactionService.postTransaction(created.id);
      await attachments.linkTo(created.id).catch(() => toast({ variant: "error", title: "Saved, but the attachments could not be linked" }));
      if (useTplId) await advanceRecurring(useTplId).catch(() => undefined);
      toast({ variant: "success", title: isCheck ? "Check saved" : "Expense saved" });
      if (isCheck && /^\d+$/.test(checkNo.trim())) {
        checkNoTyped.current = false;
        setCheckNo(String(Number(checkNo) + 1).padStart(checkNo.trim().length, "0"));
      }
      if (after === "close") closePage();
      else {
        resetForm();
        services.accountService.listAccounts().then(setAccounts).catch(() => undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : isCheck ? "Could not save this check." : "Could not save this expense.");
    } finally {
      setSaving(false);
    }
  }

  // RightTool helpers on the lines and memo.
  const clearZeroLines = () => setLines((current) => { const kept = current.filter((l) => cents(l.amount) > 0 || l.categoryAccountId || l.description); return kept.length >= 2 ? kept : [...kept, ...Array.from({ length: 2 - kept.length }, blankLine)]; });
  // RIGHTTOOL #99 Copy Down & Copy Rows
  // RightTool "Copy Down": copy the highlighted line's value to every line below it.
  const copyDown = (field: "categoryAccountId" | "description" | "className") => setLines((current) => {
    const at = current.findIndex((l) => l.id === activeLineId);
    if (at < 0) return current;
    return current.map((l, i) => (i > at ? { ...l, [field]: current[at]![field] } : l));
  });
  // RIGHTTOOL #197 Cost Allocation Tools
  // RightTool "Cost Allocation": add an extra cost (freight, fees) to the lines in proportion to their amounts.
  const allocateExtraCost = () => {
    const text = window.prompt("Extra cost to spread over the lines by amount (for example freight)", "");
    const extra = Math.round(Number(text) * 100);
    if (!text || !Number.isFinite(extra) || extra === 0) return;
    if (!lines.some((l) => cents(l.amount) > 0)) return toast({ variant: "error", title: "Enter amounts on the lines first" });
    setLines((current) => { const next = allocateCost(current.map((l) => cents(l.amount)), extra); return current.map((l, i) => (cents(l.amount) > 0 ? { ...l, amount: (next[i]! / 100).toFixed(2) } : l)); });
  };
  const copyNamesToMemo = () => payee && setMemo((m) => (m ? `${m} ${payee}` : payee));
  const copyDescriptionsToMemo = () => setMemo(lines.map((l) => l.description.trim()).filter(Boolean).join("; "));
  const copyMemoToDescriptions = () => setLines((current) => current.map((l) => ({ ...l, description: memo })));
  function exportCsv() {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const rows = [["Category", "Description", "Amount"], ...lines.filter((l) => l.categoryAccountId || l.description || l.amount).map((l) => [categoryName(l.categoryAccountId), l.description, l.amount])];
    const blob = new Blob([rows.map((r) => r.map(escape).join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = isCheck ? "check-lines.csv" : "expense-lines.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function applyPasted(pasted: PastedLine[]) {
    if (pasted.length === 0) return;
    const next = pasted.map((p) => ({ ...blankLine(), ...p }));
    while (next.length < 4) next.push(blankLine());
    setLines(next);
    const missing = pasted.filter((p) => !p.categoryAccountId).length;
    if (missing > 0) toast({ variant: "info", title: missing === 1 ? "1 line still needs a category" : `${missing} lines still need a category` });
  }
  // The list the paste dialog matches against, as a CSV to build a spreadsheet from.
  function exportAccountList() {
    const rows = ["Category", ...categoryOptions.map((o) => `"${o.label.replaceAll('"', '""')}"`)].join("\n");
    const url = URL.createObjectURL(new Blob([rows], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "categories.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function setColumn(key: keyof Columns, on: boolean) {
    const next = { ...columns, [key]: on };
    setColumns(next);
    try {
      window.localStorage.setItem(COLUMNS_KEY, JSON.stringify(next));
    } catch {
      // not persisted
    }
  }
  function toggleTags(on: boolean) {
    setUseTags(on);
    try {
      window.localStorage.setItem(TAGS_KEY, on ? "1" : "0");
    } catch {
      // not persisted
    }
  }
  // Sales Receipt: the payee becomes the customer; each line keeps its description and amount (the service is chosen there).
  // RIGHTTOOL #125 Copy To Different Transaction Types
  function copyToSalesReceipt(refund = false) {
    const filled = lines.filter((l) => l.description || Number(l.amount) > 0);
    try {
      window.localStorage.setItem(refund ? "newgl:refund-copy:v1" : "newgl:sales-receipt-copy:v1", JSON.stringify({ payee, memo, lines: filled.map(({ description, amount }) => ({ description, amount })) }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open(refund ? "/refundreceipt?rt=close&copy=1" : "/salesreceipt?rt=close&copy=1", "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  // Bill: the payee, memo and category lines go to a new bill (the vendor is matched by name).
  function copyToBill() {
    const filled = lines.filter((l) => l.categoryAccountId || Number(l.amount) > 0);
    try {
      window.localStorage.setItem("newgl:bill-copy:v1", JSON.stringify({ payee, memo, lines: filled.map(({ categoryAccountId, description, amount }) => ({ categoryAccountId, description, amount })) }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open("/all-apps/expenses-bills/bills?new=1&copy=1", "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  // Journal Entry: each category line becomes a debit, and the payment account gets one credit for the total.
  function copyToJournal() {
    const filled = lines.filter((l) => l.categoryAccountId && Number(l.amount) > 0);
    if (filled.length === 0 || !paymentAccountId) {
      toast({ variant: "error", title: "Choose the payment account and at least one category line with an amount first" });
      return;
    }
    const total = filled.reduce((sum, l) => sum + Number(l.amount), 0);
    const journalLines = [
      ...filled.map((l) => ({ accountId: l.categoryAccountId, debit: String(Number(l.amount)), credit: "", description: l.description, name: payee })),
      { accountId: paymentAccountId, debit: "", credit: String(Math.round(total * 100) / 100), description: "", name: payee }
    ];
    try {
      window.localStorage.setItem("newgl:journal-copy:v1", JSON.stringify({ memo, lines: journalLines }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open("/journal?rt=close&copy=1", "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  // Invoice and Estimate: each line keeps its description (or its category's name) and amount; the customer and items are chosen there.
  function copyToDocument(kind: "invoice" | "estimate") {
    const filled = lines.filter((l) => Number(l.amount) > 0);
    if (filled.length === 0) {
      toast({ variant: "error", title: "Enter at least one line with an amount first" });
      return;
    }
    const copied = filled.map((l) => ({ description: l.description || accounts.find((a) => a.id === l.categoryAccountId)?.name || "", amount: l.amount }));
    try {
      window.localStorage.setItem(COPY_TO_KEYS[kind], JSON.stringify({ memo, lines: copied }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open(kind === "invoice" ? "/all-apps/sales-get-paid/invoices?new=1&copy=1" : "/all-apps/customer-hub/estimates?new=1&copy=1", "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  // Credit memo, vendor credit and credit card credit: the payee, memo and lines go to a new one.
  function copyToCredit(path: "creditmemo" | "vendorcredit" | "cccredit") {
    const filled = lines.filter((l) => Number(l.amount) > 0);
    if (filled.length === 0) {
      toast({ variant: "error", title: "Enter at least one line with an amount first" });
      return;
    }
    // A credit memo's lines are income accounts, so the expense categories are not carried over to it.
    const copied = filled.map((l) => ({ accountId: path === "creditmemo" ? "" : l.categoryAccountId, description: l.description, amount: l.amount }));
    try {
      window.localStorage.setItem(`newgl:credit-copy:v1:${path}`, JSON.stringify({ payee, memo, lines: copied }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open(`/${path}?rt=close&copy=1`, "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  // Purchase orders, sales orders and delayed charges/credits: the lines go to a new one. A purchase order is
  // for the same payee (as its vendor) and keeps the expense categories; the others are for a customer.
  function copyToNonPosting(kind: DocumentKind) {
    const filled = lines.filter((l) => Number(l.amount) > 0);
    if (filled.length === 0) {
      toast({ variant: "error", title: "Enter at least one line with an amount first" });
      return;
    }
    const isPurchase = kind === "PURCHASE_ORDER";
    const copied = filled.map((l) => ({
      accountId: isPurchase ? l.categoryAccountId : undefined,
      description: l.description || (isPurchase ? "" : accounts.find((a) => a.id === l.categoryAccountId)?.name ?? ""),
      amount: l.amount
    }));
    try {
      window.localStorage.setItem(documentCopyKey(kind), JSON.stringify({ contactName: isPurchase ? payee : undefined, memo, lines: copied }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open(`${DOCUMENT_KINDS[kind].path}?new=1&copy=1`, "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  // Expense and Check share this form: copying to either opens a new one pre-filled with this one.
  function copyTo() {
    if (!copyTarget) return;
    if (copyTarget === "Journal Entry") return copyToJournal();
    if (copyTarget === "Bill") return copyToBill();
    if (copyTarget === "Sales Receipt") return copyToSalesReceipt();
    if (copyTarget === "Invoice") return copyToDocument("invoice");
    if (copyTarget === "Estimate") return copyToDocument("estimate");
    if (copyTarget === "Credit Memo") return copyToCredit("creditmemo");
    if (copyTarget === "Vendor Credit") return copyToCredit("vendorcredit");
    if (copyTarget === "Credit Card Credit") return copyToCredit("cccredit");
    if (copyTarget === "Refund Receipt") return copyToSalesReceipt(true);
    if (copyTarget === "Purchase Order") return copyToNonPosting("PURCHASE_ORDER");
    if (copyTarget === "Sales Order") return copyToNonPosting("SALES_ORDER");
    if (copyTarget === "Delayed Charge") return copyToNonPosting("DELAYED_CHARGE");
    if (copyTarget === "Delayed Credit") return copyToNonPosting("DELAYED_CREDIT");
    if (copyTarget !== "Expense" && copyTarget !== "Check") {
      toast({ variant: "info", title: `Copying to ${copyTarget} isn't available yet` });
      return;
    }
    try {
      window.localStorage.setItem(COPY_KEY, JSON.stringify({ payee, method, memo, lines: lines.map(({ categoryAccountId, description, amount }) => ({ categoryAccountId, description, amount })) }));
    } catch {
      toast({ variant: "error", title: "Could not copy this expense" });
      return;
    }
    window.open(`/${copyTarget === "Check" ? "check" : "expense"}?rtAccountId=${encodeURIComponent(paymentAccountId)}&rt=close&copy=1`, "_blank");
    setPanel(null);
    setCopyTarget("");
  }
  function addMethod() {
    const name = newMethod.trim();
    if (!name) return;
    const next = [...new Set([...customMethods, name])];
    setCustomMethods(next);
    try {
      window.localStorage.setItem(METHODS_KEY, JSON.stringify(next));
    } catch {
      // not persisted; still usable for this visit
    }
    setMethod(name);
    setNewMethod("");
    setMethodModalOpen(false);
  }

  function applyTemplate(t: RecurringTemplate) {
    const f = (t.formState ?? {}) as { payee?: string; paymentAccountId?: string; method?: string; memo?: string; mailing?: string; lines?: Omit<Line, "id">[] };
    setPayee(f.payee ?? t.payload.payee ?? "");
    if (f.paymentAccountId) setPaymentAccountId(f.paymentAccountId);
    setMethod(f.method ?? "");
    setMemo(f.memo ?? t.payload.memo ?? "");
    if (f.lines?.length) {
      const next = f.lines.map((l) => ({ ...blankLine(), categoryAccountId: l.categoryAccountId ?? "", description: l.description ?? "", amount: l.amount ?? "" }));
      while (next.length < 4) next.push(blankLine());
      setLines(next);
    }
    if (editParam) {
      tpl.load(t);
    } else {
      setUseTplId(t.id);
    }
  }

  async function saveTemplate() {
    if (!paymentAccount) return setError(isCheck ? "Choose the bank account." : "Choose the payment account.");
    const head = tpl.buildBody();
    if ("error" in head) return setError(head.error);
    const used = lines.filter((l) => l.categoryAccountId || cents(l.amount) > 0);
    if (used.length === 0) return setError("Add at least one line with a category and an amount.");
    if (used.some((l) => !l.categoryAccountId)) return setError("Every line with an amount needs a category.");
    if (used.some((l) => cents(l.amount) <= 0)) return setError("Every line needs an amount above zero.");
    const body = {
      ...head,
      payload: {
        memo: memo.trim() || undefined,
        payee: payee.trim() || undefined,
        accountLabel: used.length > 1 ? "Split" : categoryName(used[0].categoryAccountId),
        sourceAccountId: paymentAccount.id,
        postings: [
          ...used.map((l) => ({ accountId: l.categoryAccountId, type: "DEBIT" as const, amount: cents(l.amount) / 100 })),
          { accountId: paymentAccount.id, type: "CREDIT" as const, amount: totalCents / 100 }
        ]
      },
      formState: { payee, paymentAccountId: paymentAccount.id, method, memo, mailing, lines: used.map(({ categoryAccountId, description, amount }) => ({ categoryAccountId, description, amount })) }
    };
    setSaving(true);
    setError(null);
    try {
      if (tpl.id) await updateRecurring(tpl.id, body);
      else await createRecurring({ ...body, kind: isCheck ? "CHECK" : "EXPENSE" });
      toast({ variant: "success", title: "Recurring template saved" });
      closePage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this template.");
    } finally {
      setSaving(false);
    }
  }

  const footer = tpl.active ? (
    <>
      <div className="flex items-center gap-3">
        <Button variant="secondary" className="!rounded-md" onClick={closePage}>Cancel</Button>
        <Button variant="secondary" className="!rounded-md" onClick={resetForm}>Clear</Button>
      </div>
      <button type="button" onClick={() => { tpl.cancel(); setError(null); }} className="text-base text-[var(--color-text-global)] hover:underline">Cancel make recurring</button>
      <Button className="!rounded-md" disabled={saving} onClick={() => void saveTemplate()}>{saving ? "Saving..." : "Save template"}</Button>
    </>
  ) : (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-8 text-base">
      <button type="button" onClick={closePage} className={OUTLINE_BUTTON}>Cancel</button>
      {txnId ? null : <button type="button" onClick={resetForm} className={FOOTER_LINK}>Clear</button>}
      {isCheck ? (
        <>
          <button type="button" onClick={() => void printSaved(loaded, "check")} className={FOOTER_LINK}>Print check</button>
          <OrderChecksLink className={FOOTER_LINK} />
        </>
      ) : null}
      <button type="button" onClick={() => tpl.start(date)} className={FOOTER_LINK}>Make recurring</button>
      <MoreMenu transaction={loaded} onRemoved={closePage} className={FOOTER_LINK} />
      <div className="ml-6 flex items-center gap-4">
        {/* RIGHTTOOL #113 Enable Save Button in All Transactions */}
        <button type="button" disabled={saving || Boolean(txnId && !loaded)} onClick={() => void save("stay")} className={`${OUTLINE_BUTTON} disabled:opacity-50`}>Save</button>
        <div ref={saveMenuRef} className="relative inline-flex">
          <Button variant="primary" className="!rounded-l-md !rounded-r-none" disabled={saving || Boolean(txnId && !loaded)} onClick={() => void save("close")}>{saving ? "Saving..." : "Save and close"}</Button>
          <Button variant="primary" className="!rounded-l-none !rounded-r-md border-l border-l-white/30 !min-w-0 px-2" aria-label="More save options" disabled={saving || Boolean(txnId && !loaded)} onClick={() => setSaveMenuOpen((v) => !v)}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
          {saveMenuOpen ? (
            <div className="absolute bottom-full right-0 mb-1 w-40 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
              <button type="button" onClick={() => void save(txnId ? "new" : "stay")} className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">Save and new</button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <FullScreenFormShell
      title={
        <>
          <span className="font-semibold">{isCheck ? `Check #${checkNo}` : "Expense"}</span>
          {loaded?.reconcileStatus === "R" ? <span className="text-lg text-[var(--color-negative)]">(Reconciled)</span> : null}
        </>
      }
      onClose={closePage}
      centerTools
      toolbar={
        tpl.active ? null : <button type="button" onClick={() => setPanel("copy")} className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">
          <Copy className="h-5 w-5" aria-hidden="true" />
          Copy
        </button>
      }
      onSettings={() => setPanel("settings")}
      settingsLabel="Choose what you use"
      footer={footer}
    >
      <div className="flex-1 overflow-y-auto px-6 pb-6 pt-5">
        {tpl.active ? (
          <div className="pb-6">
            <p className="mb-3 text-sm font-semibold text-[var(--color-text-global)]">{isCheck ? "Recurring Check" : "Recurring Expense"}</p>
            <RecurringNameRow tpl={tpl} />
            <div className="flex flex-wrap gap-8 border-b border-[var(--color-divider-tertiary)] py-5">
            <div className="w-[320px]">
              <span className={LABEL}>Payee</span>
              <Select value={payee} onChange={setPayee} options={payeeOptions} placeholder="Who did you pay?" allowCustomValue={false} onAddNew={() => setPayeeModalOpen(true)} addNewLabel="+ Add new" />
              {payeeRecord ? (
                <button type="button" onClick={() => window.open(`/${"is1099Contractor" in payeeRecord ? "vendor" : "customer"}detail?nameId=${encodeURIComponent(payeeRecord.id)}`, "_blank")} className="mt-1 block text-sm font-medium text-[var(--color-negative)] hover:underline">
                  {/* RIGHTTOOL #107 Transaction Payee Detail Link */}
                  Payee Details
                </button>
              ) : null}
            </div>

              <div className="w-[320px]">
                <span className={LABEL}>{isCheck ? "Bank Account" : "Payment account"}</span>
                <Select value={paymentAccountId} onChange={setPaymentAccountId} options={paymentOptions} placeholder="Select account" allowCustomValue={false} onAddNew={() => setAccountModalOpen(true)} addNewLabel="+ Add new" />
              </div>
            </div>
            <RecurringIntervalRow tpl={tpl} />
            {!isCheck ? (
              <div className="py-5">
                <span className={LABEL}>Payment Method</span>
                <div className="w-[240px]"><Select value={method} onChange={setMethod} options={methodOptions} placeholder="" allowCustomValue={false} onAddNew={() => setMethodModalOpen(true)} addNewLabel="+ Add new" /></div>
              </div>
            ) : null}
          </div>
        ) : (
        <div className={headerOpen ? "" : "hidden"}>
        <div className="flex flex-wrap items-start justify-between gap-6 pb-6">
          <div className="flex flex-wrap gap-6">
            <div className="w-[320px]">
              <span className={LABEL}>Payee</span>
              <Select value={payee} onChange={setPayee} options={payeeOptions} placeholder="Who did you pay?" allowCustomValue={false} onAddNew={() => setPayeeModalOpen(true)} addNewLabel="+ Add new" />
              {payeeRecord ? (
                <button type="button" onClick={() => window.open(`/${"is1099Contractor" in payeeRecord ? "vendor" : "customer"}detail?nameId=${encodeURIComponent(payeeRecord.id)}`, "_blank")} className="mt-1 block text-sm font-medium text-[var(--color-negative)] hover:underline">
                  Payee Details
                </button>
              ) : null}
            </div>
            <div className="w-[320px]">
              <span className={LABEL}>{isCheck ? "Bank Account" : "Payment account"}</span>
              <Select value={paymentAccountId} onChange={setPaymentAccountId} options={paymentOptions} placeholder="Select account" allowCustomValue={false} onAddNew={() => setAccountModalOpen(true)} addNewLabel="+ Add new" />
            </div>
            {paymentAccount ? (
              <p className="self-center pt-5 text-sm">
                <strong className="text-[var(--color-text-global)]">Balance</strong> {money(paymentAccount.currentBalance)}
              </p>
            ) : null}
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase text-[var(--color-text-global)]">Amount</p>
            <p className="text-5xl font-bold text-[var(--color-text-global)]">{money(totalCents / 100)}</p>
          </div>
        </div>

        {isCheck ? (
          <div className="flex flex-wrap items-start gap-6 pb-6">
            <div className="w-[350px]">
              <label className={LABEL} htmlFor="check-mailing">Mailing address</label>
              <textarea id="check-mailing" value={mailing} onChange={(event) => setMailing(event.target.value)} className={`${INPUT_BASE_CLASSES} h-[154px] resize-none rounded px-3 py-2 text-sm`} />
            </div>
            <div>
              <label className={LABEL} htmlFor="expense-date">Payment date</label>
              <DateField id="expense-date" value={date} onChange={setDate} className="w-[200px]" />
            </div>
            <div>
              <label className={LABEL} htmlFor="check-no">Check no.</label>
              <InputField id="check-no" value={checkNo} disabled={printLater} onChange={(event) => { checkNoTyped.current = true; setCheckNo(event.target.value); }} className="w-[214px]" />
              <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm"><input type="checkbox" checked={printLater} onChange={(event) => setPrintLater(event.target.checked)} className={CHECKBOX} />Print later</label>
            </div>
          </div>
        ) : (
        <div className="flex flex-wrap gap-6 pb-6">
          <div>
            <label className={LABEL} htmlFor="expense-date">Payment Date</label>
            <DateField id="expense-date" value={date} onChange={setDate} className="w-[200px]" />
          </div>
          <div className="w-[240px]">
            <span className={LABEL}>Payment Method</span>
            <Select value={method} onChange={setMethod} options={methodOptions} placeholder="" allowCustomValue={false} onAddNew={() => setMethodModalOpen(true)} addNewLabel="+ Add new" />
          </div>
          <div>
            <label className={LABEL} htmlFor="expense-ref">Ref no.</label>
            <InputField id="expense-ref" value={refNo} onChange={(event) => setRefNo(event.target.value)} className="w-[214px]" />
          </div>
        </div>
        )}

        </div>
        )}

        <section className="rounded-lg bg-[var(--color-container-background-primary)] px-6 pb-6 pt-2">
          {tpl.active ? null : (
            <button type="button" onClick={() => setHeaderOpen((v) => !v)} aria-expanded={headerOpen} aria-label={headerOpen ? "Hide header" : "Show header"} className="relative -top-6 mx-auto -mb-3 flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] text-[var(--color-icon-secondary)]">
              {headerOpen ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
            </button>
          )}
              <div className="mb-2 flex justify-end gap-3 text-[var(--color-text-global)]">
                <button type="button" onClick={exportCsv} aria-label="Export lines" title="Export lines" className="hover:text-[var(--color-link-action)]"><SquareArrowOutUpRight className="h-5 w-5" aria-hidden="true" /></button>
                <button type="button" onClick={() => setPasteOpen(true)} aria-label="Paste from Excel" title="Paste from Excel" className="hover:text-[var(--color-link-action)]"><ClipboardPaste className="h-5 w-5" aria-hidden="true" /></button>
                <div ref={columnsRef} className="relative">
                  <button type="button" onClick={() => setColumnsOpen((v) => !v)} aria-label="Table settings" aria-expanded={columnsOpen} className="hover:text-[var(--color-link-action)]"><Settings className="h-5 w-5" aria-hidden="true" /></button>
                  {columnsOpen ? (
                    <div role="dialog" aria-label="Columns" className="absolute right-[-12px] top-full z-20 mt-3 w-[250px] rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-4 pb-4 pt-3 shadow-lg">
                      <span aria-hidden="true" className="absolute -top-[7px] right-[18px] h-3 w-3 rotate-45 border-l border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]" />
                      <button type="button" onClick={() => setColumnsOpen(false)} aria-label="Close columns" className="ml-auto mr-1 block text-[var(--color-icon-secondary)]"><X className="h-5 w-5" aria-hidden="true" /></button>
                      <p className="mt-2 text-sm text-[var(--color-text-global)]">Columns</p>
                      <ul className="mt-2 space-y-3 text-sm uppercase text-[var(--color-text-global)]">
                        <li><label className="flex items-center gap-3 opacity-60"><input type="checkbox" checked disabled className={CHECKBOX} />Category</label></li>
                        <li><label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={columns.description} onChange={(event) => setColumn("description", event.target.checked)} className={CHECKBOX} />Description</label></li>
                        <li><label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={columns.amount} onChange={(event) => setColumn("amount", event.target.checked)} className={CHECKBOX} />Amount</label></li>
                        <li><label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={columns.class} onChange={(event) => setColumn("class", event.target.checked)} className={CHECKBOX} />Class</label></li>
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-6" />
                  <col className="w-10" />
                  <col className="w-[28%]" />
                  {columns.class ? <col className="w-[16%]" /> : null}
                  {columns.description ? <col /> : null}
                  {columns.amount ? <col className="w-[18%]" /> : null}
                  {!columns.description && !columns.amount ? <col /> : null}
                  <col className="w-12" />
                  <col className="w-12" />
                </colgroup>
                <thead>
                  <tr className="border-b border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase text-[var(--color-text-global)]">
                    <th aria-hidden="true" />
                    <th className="px-2 py-3 text-center">#</th>
                    <th className="px-2 py-3">Category</th>
                    {columns.class ? <th className="border-l border-[var(--color-divider-tertiary)] px-2 py-3">Class</th> : null}
                    {columns.description ? <th className="border-l border-[var(--color-divider-tertiary)] px-2 py-3">Description</th> : null}
                    {columns.amount ? <th className="border-l border-[var(--color-divider-tertiary)] px-2 py-3 text-right">Amount</th> : null}
                    {!columns.description && !columns.amount ? <th /> : null}
                    <th />
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, index) => (
                    <tr key={line.id} onClick={() => setActiveLineId(line.id)} onFocus={() => setActiveLineId(line.id)} className={`h-[53px] border-b border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)] ${index % 2 === 0 ? "bg-[var(--color-table-row-secondary)]" : ""}`}>
                      <td className="text-[var(--color-icon-muted)]"><GripVertical className="h-4 w-4" aria-hidden="true" /></td>
                      <td className="px-2 py-2 text-center">{index + 1}</td>
                      <td className="px-2 py-2">
                        {activeLineId === line.id ? (
                          <Select value={line.categoryAccountId} onChange={(v) => updateLine(line.id, { categoryAccountId: v })} options={categoryOptions} placeholder="" allowCustomValue={false} />
                        ) : (
                          <button type="button" aria-label={`Line ${index + 1} category`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{categoryName(line.categoryAccountId)}</button>
                        )}
                      </td>
                      {columns.class ? <td className="border-l border-[var(--color-divider-tertiary)] px-2 py-2"><input list="expense-classes" value={line.className} onChange={(event) => updateLine(line.id, { className: event.target.value })} aria-label={`Line ${index + 1} class`} className={`${INPUT_BASE_CLASSES} h-9 rounded px-3 text-sm`} /></td> : null}
                      {columns.description ? <td className="border-l border-[var(--color-divider-tertiary)] px-2 py-2">
                        {activeLineId === line.id ? (
                          <input value={line.description} onChange={(event) => updateLine(line.id, { description: event.target.value })} aria-label={`Line ${index + 1} description`} className={`${INPUT_BASE_CLASSES} h-9 rounded px-3 text-sm`} />
                        ) : (
                          <button type="button" aria-label={`Line ${index + 1} description`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full truncate px-3 text-left">{line.description}</button>
                        )}
                      </td> : null}
                      {columns.amount ? <td className="border-l border-[var(--color-divider-tertiary)] px-2 py-2">
                        {activeLineId === line.id ? (
                          <input type="number" min="0" step="0.01" value={line.amount} onChange={(event) => updateLine(line.id, { amount: event.target.value })} aria-label={`Line ${index + 1} amount`} className={`${INPUT_BASE_CLASSES} h-9 rounded px-3 text-right text-sm`} />
                        ) : (
                          <button type="button" aria-label={`Line ${index + 1} amount`} onClick={() => setActiveLineId(line.id)} className="block min-h-9 w-full px-3 text-right">{line.amount === "" ? "" : money(cents(line.amount) / 100)}</button>
                        )}
                      </td> : null}
                      {!columns.description && !columns.amount ? <td /> : null}
                      <td className="px-1 text-center">
                        <button type="button" aria-label="Copy line" onClick={() => setLines((current) => { const i = current.findIndex((l) => l.id === line.id); return [...current.slice(0, i + 1), { ...line, id: blankLine().id }, ...current.slice(i + 1)]; })} className="text-[var(--color-text-global)]">
                          <Copy className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </td>
                      <td className="px-1 text-center">
                        <button type="button" aria-label="Delete line" onClick={() => setLines((current) => (current.length > 1 ? current.filter((l) => l.id !== line.id) : [blankLine()]))} className="text-[var(--color-text-global)] hover:text-[var(--color-negative)]">
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={PLAIN_BUTTON} onClick={() => setLines((current) => [...current, blankLine(), blankLine()])}>
                    <Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Add lines
                  </button>
                  <button type="button" className={PLAIN_BUTTON} onClick={() => setLines(startingLines())}>Clear all lines</button>
                  <button type="button" className={RT_BUTTON} onClick={clearZeroLines}>Clear 0 Value Lines</button>
                  <button type="button" className={RT_BUTTON} onClick={allocateExtraCost}>Allocate extra cost</button>
                  <button type="button" disabled={!activeLineId} title="Click a line first, then copy its value to all the lines below" className={RT_BUTTON} onClick={() => copyDown("categoryAccountId")}>Copy category down</button>
                  <button type="button" disabled={!activeLineId} title="Click a line first, then copy its value to all the lines below" className={RT_BUTTON} onClick={() => copyDown("description")}>Copy description down</button>
                  <button type="button" className={RT_BUTTON} onClick={exportCsv}>Export CSV</button>
                  <button type="button" className={RT_BUTTON} onClick={() => setPasteOpen(true)}>Paste From Excel</button>
                  <button type="button" disabled={!loaded} title={loaded ? undefined : "Save the expense first"} className={`${RT_BUTTON} disabled:cursor-not-allowed disabled:opacity-60`} onClick={() => setLocationJeOpen(true)}>Location JE</button>
                </div>
                <p className="flex gap-16 pr-14 text-base font-semibold text-[var(--color-text-global)]">
                  <span>Total</span>
                  <span>{money(totalCents / 100)}</span>
                </p>
              </div>

          <datalist id="expense-classes">{used.classes.map((c) => <option key={c} value={c} />)}</datalist>
          <div className="mt-6 flex flex-wrap gap-8">
            {useTags ? <div className="w-[320px] max-w-full"><TagsInput id="expense-tags" value={tags} onChange={setTags} suggestions={used.tags} /></div> : null}
            <div className="w-[240px] max-w-full"><SuggestField id="expense-location" label="Location" value={location} onChange={setLocation} suggestions={used.locations} /></div>
          </div>
          <div className="mt-6 flex flex-wrap gap-8">
            <div className="w-[520px] max-w-full">
              <label className={LABEL} htmlFor="expense-memo">Memo</label>
              <textarea id="expense-memo" value={memo} onChange={(event) => setMemo(event.target.value)} className={`${INPUT_BASE_CLASSES} h-40 resize-y rounded px-3 py-2 text-sm`} />
              <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
                <button type="button" className={RT_LINK} onClick={copyNamesToMemo} disabled={!payee}>Copy Names To Memo</button>
                {useTags ? <button type="button" className={RT_LINK} onClick={() => setMemo(tagsToMemo(memo, parseTags(tags)))} disabled={parseTags(tags).length === 0}>Copy Tags To Memo</button> : <span />}
                <button type="button" className={RT_LINK} onClick={copyDescriptionsToMemo}>Copy Descriptions To Memo</button>
                <span />
                <button type="button" className={RT_LINK} onClick={copyMemoToDescriptions}>Copy Memo to Descriptions</button>
              </div>
            </div>
            <div className="w-[520px] max-w-full">
              <AttachmentsField attachments={attachments} formLabel={isCheck ? "Check" : "Expense"} />
            </div>
          </div>
          <p className="mt-6 text-center"><a href="https://www.intuit.com/privacy/" target="_blank" rel="noreferrer" className="text-[var(--color-link-action)] hover:underline">Privacy</a></p>
        </section>
        {error ?? loadError ? <p className="mt-3 text-sm text-[var(--color-negative)]" role="alert">{error ?? loadError}</p> : null}
      </div>


      <PayeeSideModal
        open={payeeModalOpen}
        onClose={() => setPayeeModalOpen(false)}
        onSave={(created) => {
          savePayee(created).then(() => setPayee(created.name)).catch((err) => toast({ variant: "error", title: "Could not add contact", description: err instanceof Error ? err.message : undefined }));
        }}
      />
      <ExpensePasteModal open={pasteOpen} accounts={categoryOptions.map((o) => ({ id: o.value, name: o.label }))} onClose={() => setPasteOpen(false)} onApply={applyPasted} onExportList={exportAccountList} />
      <AddAccountModal
        open={accountModalOpen}
        accounts={accounts}
        onClose={() => setAccountModalOpen(false)}
        onSave={async (input) => {
          const created = await services.accountService.createAccount({ code: nextAccountCode(accounts), name: input.name, category: input.category, subtype: input.subtype, currency: "USD", openingBalance: input.openingBalance });
          setAccounts(await services.accountService.listAccounts());
          setPaymentAccountId(created.id);
          return created;
        }}
      />
      <Modal open={methodModalOpen} onClose={() => setMethodModalOpen(false)} title="New payment method" size="sm">
        <InputField value={newMethod} onChange={(event) => setNewMethod(event.target.value)} placeholder="Payment method name" aria-label="Payment method name" autoFocus onKeyDown={(event) => event.key === "Enter" && addMethod()} />
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setMethodModalOpen(false)}>Cancel</Button>
          <Button onClick={addMethod} disabled={!newMethod.trim()}>Save</Button>
        </div>
      </Modal>
      {panel ? (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/30">
          <button type="button" aria-label="Close panel" tabIndex={-1} className="h-full flex-1" onClick={() => setPanel(null)} />
          <aside className="flex h-full w-[min(1650px,94vw)] flex-col overflow-y-auto bg-[var(--color-container-background-primary)] px-8 pb-8 pt-6 shadow-2xl" role="dialog" aria-label={panel === "copy" ? "Copy options" : "Choose what you use"}>
            <div className="relative text-center">
              <h2 className="text-lg text-[var(--color-text-global)]">{panel === "copy" ? "Copy options" : "Choose what you use"}</h2>
              <button type="button" onClick={() => setPanel(null)} aria-label="Close" className="absolute right-0 top-0 -mt-1 rounded-md p-1.5 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ui-primary)]">
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
            {panel === "copy" ? (
              <section className="mt-8 rounded-lg border border-[var(--color-container-border-secondary)]">
                <button type="button" onClick={() => setCopyCardOpen((v) => !v)} aria-expanded={copyCardOpen} className="flex w-full items-center justify-between px-6 py-5 text-left text-lg font-semibold text-[var(--color-text-global)]">
                  Copy data to another transaction
                  {copyCardOpen ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
                </button>
                {copyCardOpen ? (
                  <div className="flex items-end justify-between gap-6 border-t border-[var(--color-divider-tertiary)] px-6 pb-8 pt-8">
                    <div className="w-[260px]">
                      <span className={LABEL}>Copy to</span>
                      <Select value={copyTarget} onChange={setCopyTarget} options={COPY_TARGETS.map((t) => ({ value: t, label: t }))} placeholder="Select..." allowCustomValue={false} />
                    </div>
                    <Button variant="secondary" className="!rounded-md" disabled={!copyTarget} onClick={copyTo}>Copy</Button>
                  </div>
                ) : null}
              </section>
            ) : (
              <div className="mt-6">
                <p className="text-base">Changes you make here apply to all expense forms.</p>
                <label className="mt-6 flex cursor-pointer items-center gap-3 text-base text-[var(--color-text-global)]">
                  <input type="checkbox" checked={useTags} onChange={(event) => toggleTags(event.target.checked)} className={CHECKBOX} />
                  Tags
                </label>
              </div>
            )}
          </aside>
        </div>
      ) : null}
      {locationJeOpen && loaded ? <LocationJeDialog expense={loaded} accounts={accounts} locations={used.locations} onClose={() => setLocationJeOpen(false)} /> : null}
    </FullScreenFormShell>
  );
}
