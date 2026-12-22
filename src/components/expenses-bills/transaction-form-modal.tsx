"use client";

import { externalServices, OFF_REASON } from "@/lib/external-services";
import { SuggestField, useUsedDetails } from "@/components/accounting/tags-field";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { OrderChecksLink } from "@/components/accounting/order-checks-link";
import { BILL_TERMS, dueDateForTerms } from "@/lib/accounting/bill-terms";
import { localTodayIso } from "@/shared/utils/date";
import { useRef, useState, useEffect } from "react";
import { RecurringIntervalRow, RecurringNameRow, useRecurringTemplate } from "@/components/accounting/recurring-template-fields";
import { AUTOFILL_MAX_BYTES, AUTOFILL_TYPES, buildAutofill } from "@/lib/ai/autofill";
import { extractDocument } from "@/lib/services/ai-service";
import { createRecurring, updateRecurring, type RecurringTemplate } from "@/lib/services/recurring-service";
import { findPayableAccount } from "@/lib/accounting/receivables";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { AttachmentsField } from "@/components/accounting/attachments-field";
import { useFormAttachments } from "@/lib/hooks/use-form-attachments";
import { ChevronDown, GripVertical, History, Plus, Settings, Sparkles, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast/toast-context";
import { singleBillCategory } from "@/lib/accounting/bill-lines";
import { printHtml, billFormPrintHtml } from "@/lib/print/transaction-print";
import { localId } from "@/lib/local-store/use-local-collection";
import type { Vendor } from "@/lib/services/vendors-service";
import type { Account } from "@/modules/accounting/domain/models";

export type TxnFormType = "BILL" | "EXPENSE" | "CHECK" | "VENDOR_CREDIT" | "CREDIT_CARD_CREDIT";

const TITLES: Record<TxnFormType, string> = {
  BILL: "Bill",
  EXPENSE: "Expense",
  CHECK: "Check",
  VENDOR_CREDIT: "Vendor Credit",
  CREDIT_CARD_CREDIT: "Credit Card Credit"
};

const AMOUNT_LABELS: Record<TxnFormType, string> = {
  BILL: "Balance due",
  EXPENSE: "Amount",
  CHECK: "Amount",
  VENDOR_CREDIT: "Credit amount",
  CREDIT_CARD_CREDIT: "Amount"
};

type LineItem = { id: string; categoryAccountId: string; description: string; amount: string };

function newLineItem(): LineItem {
  return { id: localId(), categoryAccountId: "", description: "", amount: "" };
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const today = () => localTodayIso();

// One shared shell for QBO's five "expense-side" transaction forms (Bill,
// Expense, Check, Vendor Credit, Credit Card Credit) -- their header
// fields differ (handled in the switch below) but the line-items table,
// memo/attachments, and footer are the same shape every time.
//
// Phase 1, UI only per the user's direction ("focus mainly on the UI for
// now; later we'll look at the features of each option little by
// little") -- line items are real local component state (add/remove
// rows, category/description/amount all editable, total computed live),
// but Save/Save and close don't post a real transaction yet. Making that
// real means deciding how a Bill's "for review/unpaid/paid" lifecycle,
// a Check's check-number sequence, and a Credit's negative-postings
// convention each map onto the real ledger -- exactly the "features"
// the user asked to defer, not something to guess at here.
/** What "Copy to Bill" on the expense form hands over. */
export const BILL_COPY_KEY = "newgl:bill-copy:v1";
export type BillDraft = { payee?: string; memo?: string; documentId?: string; lines?: { categoryAccountId: string; description: string; amount: string }[] };

export type BillSaveInput = {
  vendorId: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  amount: number;
  /** Included in the amount. */
  taxAmount?: number;
  categoryAccountId: string;
  memo: string;
  className?: string;
  location?: string;
};

export function TransactionFormModal({
  type,
  accounts,
  vendors,
  nextCheckNumber,
  initialPayeeId = "",
  initialDraft,
  template,
  onSaveBill,
  onClose
}: {
  type: TxnFormType;
  accounts: Account[];
  vendors: Vendor[];
  nextCheckNumber: number;
  /** Pre-selects the vendor, e.g. when opened from a vendor row. */
  initialPayeeId?: string;
  /** Pre-fills the memo and lines, e.g. from "Copy to Bill". */
  initialDraft?: BillDraft;
  /** A saved recurring bill: "Use" fills the form from it, "Edit" also changes the template itself. */
  template?: { template: RecurringTemplate; edit: boolean };
  /** Only meaningful for type "BILL" -- Bills already has real local
   * persistence (unlike Expense/Check/Vendor Credit/Credit Card Credit,
   * which need a real ledger transaction posted, deferred for now), so
   * when the caller passes this, Save actually creates a Bill instead
   * of just showing the "UI preview only" toast. */
  /** Returns the id of the transaction the bill posted, so attachments can be linked to it. */
  onSaveBill?: (input: BillSaveInput) => Promise<string | undefined | void>;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const attachments = useFormAttachments();
  const tpl = useRecurringTemplate();
  const saved = template?.template.formState as { vendorId?: string; memo?: string; lines?: LineItem[] } | undefined;
  const loadTemplate = tpl.load;
  useEffect(() => {
    if (template?.edit) loadTemplate(template.template);
    // Once, when the pop-up opens with its template.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template]);
  const autofillInput = useRef<HTMLInputElement>(null);
  const [autofilling, setAutofilling] = useState(false);
  const [autofillNote, setAutofillNote] = useState("");
  const [payeeId, setPayeeId] = useState(saved?.vendorId ?? initialPayeeId);
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [mailingAddress, setMailingAddress] = useState("");
  const [billDate, setBillDate] = useState(today());
  const [dueDate, setDueDate] = useState(today());
  const [terms, setTerms] = useState("");
  const [billNo, setBillNo] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [refNo, setRefNo] = useState("");
  const [checkNo, setCheckNo] = useState(String(nextCheckNumber));
  const [printLater, setPrintLater] = useState(false);
  const [memo, setMemo] = useState(saved?.memo ?? initialDraft?.memo ?? "");
  const [lines, setLines] = useState<LineItem[]>(() => {
    if (saved?.lines?.length) return saved.lines.map((l) => ({ ...newLineItem(), categoryAccountId: l.categoryAccountId, description: l.description, amount: l.amount }));
    const copied = (initialDraft?.lines ?? []).filter((l) => l.categoryAccountId || Number(l.amount) > 0).map((l) => ({ ...newLineItem(), categoryAccountId: l.categoryAccountId, description: l.description ?? "", amount: l.amount ?? "" }));
    return copied.length > 0 ? copied : [newLineItem(), newLineItem()];
  });
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [showLinesTable, setShowLinesTable] = useState(true);

  const vendorOptions = vendors.map((v) => ({ value: v.id, label: v.name }));
  const categoryOptions = accounts
    .filter((a) => a.category === "EXPENSE" || a.category === "OTHER_EXPENSE")
    .map((a) => ({ value: a.id, label: a.name }));
  const bankAccountOptions = accounts
    .filter((a) => a.category === "BANK" || a.category === "CREDIT_CARD")
    .map((a) => ({ value: a.id, label: a.name }));
  const selectedPaymentAccount = accounts.find((a) => a.id === paymentAccountId);

  // Sales tax paid on a purchase is part of its cost, so it goes into the bill's category.
  const [tax, setTax] = useState("");
  const [className, setClassName] = useState("");
  const [location, setLocation] = useState("");
  const usedDetails = useUsedDetails();
  const taxAmount = type === "BILL" ? Math.max(0, Math.round((Number(tax) || 0) * 100) / 100) : 0;
  const total = Math.round((lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0) + taxAmount) * 100) / 100;

  function updateLine(id: string, patch: Partial<LineItem>) {
    setLines((current) => current.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setLines((current) => [...current, newLineItem()]);
  }
  function removeLine(id: string) {
    setLines((current) => current.filter((l) => l.id !== id));
  }
  function clearLines() {
    setLines([newLineItem(), newLineItem()]);
  }

  // "Save and new": the bill is saved, so the form starts again for the next one.
  function resetForm() {
    setPayeeId("");
    setMailingAddress("");
    setBillDate(today());
    setDueDate(today());
    setTerms("");
    setBillNo("");
    setMemo("");
    setTax("");
    setClassName("");
    setLocation("");
    setLines([newLineItem(), newLineItem()]);
  }

  // Print: the bill as it stands in the form, before or after saving.
  function printBill() {
    const vendorName = vendors.find((v) => v.id === payeeId)?.name ?? "";
    const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "";
    printHtml(billFormPrintHtml({ vendorName, billNo, billDate, dueDate, memo, total, lines: [...lines.filter((l) => l.categoryAccountId || Number(l.amount) > 0).map((l) => ({ category: accountName(l.categoryAccountId), description: l.description, amount: Number(l.amount) || 0 })), ...(taxAmount > 0 ? [{ category: "Sales tax", description: "", amount: taxAmount }] : [])] }));
  }

  // Autofill from file: the AI reads the document; the form is filled for review, categories stay empty.
  async function runAutofill(file: File) {
    setAutofillNote("");
    if (!AUTOFILL_TYPES.includes(file.type)) return setAutofillNote("Use a PDF, PNG, JPEG or WEBP file.");
    if (file.size > AUTOFILL_MAX_BYTES) return setAutofillNote("This file is over 10 MB.");
    setAutofilling(true);
    try {
      const fill = buildAutofill(await extractDocument(file), vendors);
      if (fill.vendorId) setPayeeId(fill.vendorId);
      if (fill.billDate) { setBillDate(fill.billDate); setPaymentDate(fill.billDate); }
      if (fill.dueDate) setDueDate(fill.dueDate);
      if (fill.documentNumber) { setBillNo(fill.documentNumber); setRefNo(fill.documentNumber); }
      if (fill.memo) setMemo(fill.memo);
      if (fill.lines.length > 0) setLines([...fill.lines.map((l) => ({ ...newLineItem(), description: l.description, amount: l.amount })), newLineItem()]);
      void attachments.upload([file]);
      setAutofillNote(
        [
          "Filled from the file. Choose a category for each line and check everything.",
          fill.unknownVendor ? `The vendor "${fill.unknownVendor}" is not in your vendor list; add it or pick another.` : ""
        ].filter(Boolean).join(" ")
      );
    } catch (err) {
      setAutofillNote(err instanceof Error && err.message ? err.message : "Could not read this file.");
    } finally {
      setAutofilling(false);
    }
  }

  // Make recurring (bills): the schedule is saved as a template; each occurrence posts a bill.
  async function saveBillTemplate() {
    const head = tpl.buildBody();
    if ("error" in head) return toast({ variant: "error", title: head.error });
    const vendor = vendors.find((v) => v.id === payeeId);
    if (!vendor) return toast({ variant: "error", title: "Choose a vendor first" });
    const category = singleBillCategory(lines);
    if ("problem" in category || total <= 0) return toast({ variant: "error", title: "problem" in category ? category.problem : "The bill total must be more than zero" });
    try {
      const services = getServiceContainer();
      let payableId = findPayableAccount(accounts as never)?.id;
      if (!payableId) payableId = (await services.accountService.createAccount({ code: String(2000 + accounts.length), name: "Accounts Payable", category: "ACCOUNTS_PAYABLE", currency: "USD" })).id;
      const dueDays = Math.max(0, Math.round((Date.parse(dueDate) - Date.parse(billDate)) / 86_400_000));
      const body = {
        ...head,
        payload: {
          memo: memo.trim() || undefined,
          payee: vendor.name,
          accountLabel: accounts.find((a) => a.id === category.categoryAccountId)?.name,
          postings: [
            { accountId: category.categoryAccountId, type: "DEBIT" as const, amount: total },
            { accountId: payableId, type: "CREDIT" as const, amount: total }
          ],
          bill: { vendorId: vendor.id, billNumber: billNo.trim() || undefined, dueDays }
        },
        formState: { vendorId: vendor.id, memo, lines }
      };
      if (tpl.id) await updateRecurring(tpl.id, body);
      else await createRecurring({ ...body, kind: "BILL" });
      toast({ variant: "success", title: tpl.id ? "Recurring bill updated" : "Recurring bill saved" });
      onClose();
    } catch (err) {
      toast({ variant: "error", title: "Could not save this template", description: err instanceof Error ? err.message : undefined });
    }
  }

  async function handleSave(andClose: boolean, andNew = false) {
    if (type === "BILL" && onSaveBill) {
      if (!payeeId) {
        toast({ variant: "error", title: "Choose a vendor first" });
        return;
      }
      const category = singleBillCategory(lines);
      if ("problem" in category || total <= 0) {
        toast({ variant: "error", title: "problem" in category ? category.problem : "The bill total must be more than zero" });
        return;
      }
      try {
        const postedId = await onSaveBill({
          vendorId: payeeId,
          billNumber: billNo.trim(),
          billDate,
          dueDate,
          amount: total,
          taxAmount,
          className: className.trim() || undefined,
          location: location.trim() || undefined,
          categoryAccountId: category.categoryAccountId,
          memo: memo.trim()
        });
        if (postedId) await attachments.linkTo(postedId).catch(() => toast({ variant: "error", title: "Bill saved, but the attachments could not be linked" }));
        toast({ variant: "success", title: "Bill added" });
        if (andNew) resetForm();
        else if (andClose) onClose();
      } catch (err) {
        toast({ variant: "error", title: "Could not save this bill", description: err instanceof Error ? err.message : undefined });
      }
      return;
    }
    // The other types (vendor credit, credit card credit) open their own full forms and never reach this pop-up.
    if (andClose) onClose();
  }

  const showAutofillPanel = type === "BILL" || type === "EXPENSE";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--color-container-background-accent)]">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-6 py-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-[var(--color-text-global)]">
          <History className="h-5 w-5 text-[var(--color-icon-secondary)]" aria-hidden="true" />
          {type === "CHECK" ? `Check #${checkNo || nextCheckNumber}` : TITLES[type]}
        </h2>
        <div className="flex items-center gap-4">
          <FeedbackButton className="flex cursor-not-allowed items-center gap-1.5 text-sm font-medium text-[var(--color-text-disabled)]">
            Give feedback
          </FeedbackButton>
          <IconButton icon={Settings} label="Settings" size="sm" />
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {showAutofillPanel ? (
          <div className="w-[280px] shrink-0 overflow-y-auto border-r border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-medium text-[var(--color-text-global)]">
              <Sparkles className="h-4 w-4 text-[var(--color-ui-primary)]" aria-hidden="true" />
              Autofill this {type === "BILL" ? "bill" : "expense"}
            </div>
            <p className="mb-4 text-sm text-[var(--color-text-primary)]">
              Drag and drop documents anywhere in the dotted lines, or select one of the options to autofill from file
            </p>
            <p className="mb-4 text-xs text-[var(--color-icon-secondary)]">Supported formats: PDF, PNG, JPEG, WEBP, up to 10 MB.</p>
            <input ref={autofillInput} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden" aria-label="Autofill file" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void runAutofill(file); }} />
            <div
              className="flex gap-3"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files?.[0]; if (file && externalServices.ai) void runAutofill(file); }}
            >
              <button
                type="button"
                disabled={autofilling || !externalServices.ai}
                title={externalServices.ai ? undefined : OFF_REASON.ai}
                onClick={() => autofillInput.current?.click()}
                className="flex flex-1 flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--color-divider-tertiary)] py-4 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-table-row-hover)] disabled:cursor-wait disabled:opacity-60"
              >
                <Upload className="h-5 w-5" aria-hidden="true" />
                {autofilling ? "Reading..." : "Select files"}
              </button>
            </div>
            {autofillNote ? <p role="status" className="mt-4 text-sm text-[var(--color-text-primary)]">{autofillNote}</p> : null}
            <p className="mt-6 text-xs text-[var(--color-icon-secondary)]">
              Review before you save. The file is read by AI and is also attached to this {type === "BILL" ? "bill" : "expense"}; nothing is saved until you save.
            </p>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto">
          {tpl.active ? (
            <div className="border-b border-[var(--color-divider-tertiary)] px-6 py-4">
              <p className="mb-3 text-sm font-semibold text-[var(--color-text-global)]">Recurring Bill</p>
              <RecurringNameRow tpl={tpl} />
              <RecurringIntervalRow tpl={tpl} />
            </div>
          ) : null}
          {/* Header fields */}
          <div className="flex items-start justify-between gap-8 bg-[var(--color-container-background-accent)] px-6 py-6">
            <div className="flex-1">
              {type === "BILL" ? (
                <>
                  <div className="mb-4 w-72">
                    <Select label="Vendor" value={payeeId} onChange={setPayeeId} options={vendorOptions} placeholder="Choose a vendor" allowCustomValue={false} />
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <div className="w-64">
                      <Textarea label="Mailing address" value={mailingAddress} onChange={(e) => setMailingAddress(e.target.value)} rows={3} />
                    </div>
                    <div className="w-40">
                      <Select
                        label="Terms"
                        value={terms}
                        onChange={(value) => {
                          setTerms(value);
                          const due = dueDateForTerms(billDate, value);
                          if (due) setDueDate(due);
                        }}
                        options={BILL_TERMS.map((t) => ({ value: t.value, label: t.label }))}
                        placeholder=""
                        allowCustomValue={false}
                      />
                    </div>
                    <div className="w-40">
                      <InputField
                        label="Bill date"
                        type="date"
                        value={billDate}
                        onChange={(e) => {
                          setBillDate(e.target.value);
                          const due = dueDateForTerms(e.target.value, terms);
                          if (due) setDueDate(due);
                        }}
                      />
                    </div>
                    <div className="w-40">
                      <InputField
                        label="Due date"
                        type="date"
                        value={dueDate}
                        onChange={(e) => {
                          setDueDate(e.target.value);
                          setTerms("");
                        }}
                      />
                    </div>
                    <div className="w-36">
                      <InputField label="Bill no." value={billNo} onChange={(e) => setBillNo(e.target.value)} />
                    </div>
                  </div>
                </>
              ) : null}

              {type === "EXPENSE" ? (
                <div className="flex flex-wrap gap-6">
                  <div className="w-64">
                    <Select label="Payee" value={payeeId} onChange={setPayeeId} options={vendorOptions} placeholder="Who did you pay?" allowCustomValue />
                  </div>
                  <div className="w-64">
                    <Select label="Payment account" value={paymentAccountId} onChange={setPaymentAccountId} options={bankAccountOptions} placeholder="Select account" allowCustomValue={false} />
                    {selectedPaymentAccount ? <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">Balance {formatMoney(selectedPaymentAccount.currentBalance)}</p> : null}
                  </div>
                  <div className="w-40">
                    <InputField label="Payment Date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                  </div>
                  <div className="w-44">
                    <Select label="Payment Method" value="" onChange={() => {}} options={[]} placeholder="" allowCustomValue={false} />
                  </div>
                  <div className="w-36">
                    <InputField label="Ref no." value={refNo} onChange={(e) => setRefNo(e.target.value)} />
                  </div>
                </div>
              ) : null}

              {type === "CHECK" ? (
                <>
                  <div className="mb-4 flex flex-wrap gap-6">
                    <div className="w-64">
                      <Select label="Payee" value={payeeId} onChange={setPayeeId} options={vendorOptions} placeholder="Who did you pay?" allowCustomValue />
                    </div>
                    <div className="w-64">
                      <Select label="Bank Account" value={paymentAccountId} onChange={setPaymentAccountId} options={bankAccountOptions} placeholder="Select account" allowCustomValue={false} />
                      {selectedPaymentAccount ? <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">Balance {formatMoney(selectedPaymentAccount.currentBalance)}</p> : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-6">
                    <div className="w-64">
                      <Textarea label="Mailing address" value={mailingAddress} onChange={(e) => setMailingAddress(e.target.value)} rows={3} />
                    </div>
                    <div className="w-40">
                      <InputField label="Payment date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                    </div>
                    <div className="w-32">
                      <InputField label="Check no." value={checkNo} onChange={(e) => setCheckNo(e.target.value)} />
                    </div>
                    <Checkbox label="Print later" checked={printLater} onChange={(e) => setPrintLater(e.target.checked)} />
                  </div>
                </>
              ) : null}

              {type === "VENDOR_CREDIT" ? (
                <>
                  <div className="mb-4 w-72">
                    <Select label="Vendor" value={payeeId} onChange={setPayeeId} options={vendorOptions} placeholder="Choose a vendor" allowCustomValue={false} />
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <div className="w-64">
                      <Textarea label="Mailing address" value={mailingAddress} onChange={(e) => setMailingAddress(e.target.value)} rows={3} />
                    </div>
                    <div className="w-40">
                      <InputField label="Payment date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                    </div>
                    <div className="w-36">
                      <InputField label="Ref no." value={refNo} onChange={(e) => setRefNo(e.target.value)} />
                    </div>
                  </div>
                </>
              ) : null}

              {type === "CREDIT_CARD_CREDIT" ? (
                <div className="flex flex-wrap gap-6">
                  <div className="w-64">
                    <Select label="Payee" value={payeeId} onChange={setPayeeId} options={vendorOptions} placeholder="Who did you pay?" allowCustomValue />
                  </div>
                  <div className="w-64">
                    <Select label="Bank/Credit account" value={paymentAccountId} onChange={setPaymentAccountId} options={bankAccountOptions} placeholder="Select account" allowCustomValue={false} />
                    {selectedPaymentAccount ? <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">Balance {formatMoney(selectedPaymentAccount.currentBalance)}</p> : null}
                  </div>
                  <div className="w-40">
                    <InputField label="Payment Date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                  </div>
                  <div className="w-36">
                    <InputField label="Ref no." value={refNo} onChange={(e) => setRefNo(e.target.value)} />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="shrink-0 text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">{AMOUNT_LABELS[type]}</p>
              <p className="text-3xl font-semibold text-[var(--color-text-global)]">{formatMoney(total)}</p>
            </div>
          </div>

          {/* Line items */}
          <button
            type="button"
            onClick={() => setShowLinesTable((v) => !v)}
            aria-label={showLinesTable ? "Collapse line items" : "Expand line items"}
            className="flex w-full items-center justify-center border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1.5 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${showLinesTable ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>

          {showLinesTable ? (
            <div className="bg-[var(--color-container-background-primary)] px-6 py-4">
              <div className="mb-1 flex justify-end gap-1">
                <IconButton icon={Settings} label="Table settings" size="sm" />
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">
                    <th className="w-8 py-2"> </th>
                    <th className="w-8 py-2">#</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Amount</th>
                    <th className="w-16 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, index) => (
                    <tr key={line.id} className="border-b border-dotted border-[var(--color-divider-tertiary)]">
                      <td className="py-2 text-[var(--color-icon-secondary)]">
                        <GripVertical className="h-4 w-4 cursor-grab" aria-hidden="true" />
                      </td>
                      <td className="py-2 text-[var(--color-text-primary)]">{index + 1}</td>
                      <td className="py-2 pr-2">
                        <Select
                          value={line.categoryAccountId}
                          onChange={(value) => updateLine(line.id, { categoryAccountId: value })}
                          options={categoryOptions}
                          placeholder="Select a category"
                          allowCustomValue={false}
                          optionSize="sm"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <InputField size="sm" value={line.description} onChange={(e) => updateLine(line.id, { description: e.target.value })} />
                      </td>
                      <td className="py-2 pr-2">
                        <NumberField size="sm" currency placeholder="0.00" value={line.amount} onChange={(e) => updateLine(line.id, { amount: e.target.value })} />
                      </td>
                      <td className="py-2 text-right">
                        <button type="button" onClick={() => removeLine(line.id)} aria-label="Remove line" className="text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex items-center justify-between">
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={addLine}>
                    <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Add lines
                  </Button>
                  <Button variant="secondary" size="sm" onClick={clearLines}>
                    Clear all lines
                  </Button>
                </div>
                <div className="flex items-center gap-4">
                  {type === "BILL" ? (
                    <label className="flex items-center gap-2 text-sm">
                      Sales tax
                      <span className="w-32"><NumberField size="sm" currency placeholder="0.00" aria-label="Sales tax" value={tax} onChange={(e) => setTax(e.target.value)} /></span>
                    </label>
                  ) : null}
                  <p className="text-sm font-semibold text-[var(--color-text-global)]">Total {formatMoney(total)}</p>
                </div>
              </div>

              {type === "BILL" ? (
                <div className="mt-4 flex flex-wrap gap-4">
                  <div className="w-60"><SuggestField id="bill-class" label="Class" value={className} onChange={setClassName} suggestions={usedDetails.classes} /></div>
                  <div className="w-60"><SuggestField id="bill-location" label="Location" value={location} onChange={setLocation} suggestions={usedDetails.locations} /></div>
                </div>
              ) : null}

              <div className="mt-6 grid grid-cols-2 gap-6">
                <div>
                  <Textarea label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} rows={4} />
                </div>
                <AttachmentsField attachments={attachments} formLabel={TITLES[type]} />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-6 py-3">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <div className="flex items-center gap-4 text-sm">
          {type === "CHECK" ? (
            <>
              <button type="button" disabled title="Not available yet" className="cursor-not-allowed text-[var(--color-text-disabled)]">
                Print check
              </button>
              <OrderChecksLink className="text-[var(--color-link-action)] hover:underline" disabledClassName="cursor-not-allowed text-[var(--color-text-disabled)]" />
            </>
          ) : null}
          {type === "BILL" ? (
            <button type="button" onClick={printBill} className="text-[var(--color-link-action)] hover:underline">
              Print
            </button>
          ) : null}
          {type === "BILL" ? (
            <button type="button" onClick={() => (tpl.active ? tpl.cancel() : tpl.start(billDate))} className="text-[var(--color-link-action)] hover:underline">
              {tpl.active ? "Cancel make recurring" : "Make recurring"}
            </button>
          ) : (
            <button type="button" disabled title="Not available yet" className="cursor-not-allowed text-[var(--color-text-disabled)]">
              Make recurring
            </button>
          )}
        </div>
        {tpl.active ? (
          <Button onClick={() => void saveBillTemplate()}>Save template</Button>
        ) : (
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => handleSave(false)}>
            Save
          </Button>
          <div className="flex overflow-hidden rounded-full">
            <Button className="rounded-r-none" onClick={() => handleSave(true)}>
              {type === "BILL" ? "Save and schedule payment" : "Save and close"}
            </Button>
            <div className="relative">
              <Button className="rounded-l-none border-l border-l-white/20 px-2" aria-label="More save options" aria-expanded={saveMenuOpen} disabled={type !== "BILL"} title={type === "BILL" ? undefined : "Not available yet"} onClick={() => setSaveMenuOpen((v) => !v)}>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </Button>
              {saveMenuOpen ? (
                <div className="absolute bottom-full right-0 mb-1 w-40 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                  <button type="button" onClick={() => { setSaveMenuOpen(false); void handleSave(false, true); }} className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">Save and new</button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
