"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, ClipboardPaste, Copy, GripVertical, Lock, LockOpen, Settings, SquarePen, Trash2, X } from "lucide-react";
import { AttachmentsField } from "@/components/accounting/attachments-field";
import { FullScreenFormShell, RT_TOOLBAR_LINK, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { externalServices, OFF_REASON } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { useSalesData } from "@/components/sales/use-sales-data";
import { BrandLogos } from "@/components/sales/brand-logos";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { INPUT_BASE_CLASSES, InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast/toast-context";
import { BILL_TERMS, dueDateForTerms } from "@/lib/accounting/bill-terms";
import { COPY_TO_KEYS, blankLine, draftTotals, takeCopiedDocument, toDocumentLines, toDraftLines, withQtyRate, type DraftLine } from "@/lib/accounting/document-lines";
import type { SalesTaxRate } from "@/lib/accounting/sales-tax";
import { useCompany } from "@/lib/company/company-provider";
import { useFormAttachments } from "@/lib/hooks/use-form-attachments";
import { useCompanyData } from "@/lib/local-store/use-company-data";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { transactionPrintHtml, printHtml } from "@/lib/print/transaction-print";
import { getPaymentStatus, type PaymentStatus } from "@/lib/services/payments-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Invoice, InvoiceAdjustment, InvoiceDetails } from "@/lib/services/invoices-service";
import type { Transaction } from "@/modules/accounting/domain/models";
import { localTodayIso } from "@/shared/utils/date";

export const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
export const LABEL = "mb-1 block text-base text-[var(--color-text-global)]";
// RIGHTTOOL (no number) RightTool-style extra links and pills on the invoice and estimate forms
export const RT_LINK = "block text-left text-base text-[var(--color-link-action)] hover:underline";
export const RT_PILL = "rounded-md bg-[var(--color-container-background-secondary,#eef0f3)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:underline disabled:cursor-not-allowed";
export const PILL = "rounded-md bg-[var(--color-container-background-secondary,#eef0f3)] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
export const CELL = `${INPUT_BASE_CLASSES} h-10 rounded border-transparent bg-transparent px-2 text-base shadow-none`;
type CustomizationKey = "shipTo" | "serviceDate" | "productService" | "sku" | "total" | "invoiced" | "remaining";
const DEFAULT_CUSTOMIZATION: Record<CustomizationKey, boolean> = { shipTo: false, serviceDate: false, productService: true, sku: false, total: true, invoiced: true, remaining: true };

export type Adj = { type: "PERCENT" | "AMOUNT"; value: string };
export const NO_ADJ: Adj = { type: "PERCENT", value: "" };
export const adjToSaved = (adj: Adj): InvoiceAdjustment | undefined => (Number(adj.value) > 0 ? { type: adj.type, value: Number(adj.value) } : undefined);
export const adjFromSaved = (saved?: InvoiceAdjustment): Adj => (saved ? { type: saved.type, value: String(saved.value) } : NO_ADJ);
const adjText = (adj: Adj) => (adj.type === "PERCENT" ? `${adj.value}%` : money(Number(adj.value) || 0));
/** The company's defaults for a new invoice, set from "Edit default settings". */
type InvoiceDefaults = { terms?: string; paymentInstructions?: string; memo?: string };

/** A "% or $" switch next to a number box, for discounts, deposits and late fees. */
export function AdjustmentInput({ label, adj, onChange }: { label: string; adj: Adj; onChange: (next: Adj) => void }) {
  return (
    <span className="flex items-center gap-2">
      <select aria-label={`${label} type`} value={adj.type} onChange={(e) => onChange({ ...adj, type: e.target.value as Adj["type"] })} className="h-10 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-base">
        <option value="PERCENT">%</option>
        <option value="AMOUNT">$</option>
      </select>
      <span className="w-24"><NumberField aria-label={label} placeholder="0" value={adj.value} onChange={(e) => onChange({ ...adj, value: e.target.value })} /></span>
    </span>
  );
}

function Toggle({ checked, onChange, disabled = false, label, title }: { checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string; title?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={title} disabled={disabled} onClick={() => onChange?.(!checked)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "bg-[#2d6b5a]" : "bg-[#9aa0a6]"}`}>
      <span className={`absolute left-0 top-1 h-4 w-4 rounded-full bg-white transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

export function Accordion({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] shadow-[0_2px_6px_rgba(0,0,0,0.18)]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-6 py-6 text-left text-xl font-semibold text-[var(--color-text-global)]">
        {title}
        {open ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
      </button>
      {open ? <div className="border-t border-[var(--color-divider-tertiary)] px-5 py-4">{children}</div> : null}
    </section>
  );
}

export function ToggleRow({ label, hint, checked, onChange, disabled, title, extra }: { label: string; hint?: boolean; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; title?: string; extra?: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2.5 text-base text-[var(--color-text-global)]">
      <span className={hint ? "underline decoration-dotted underline-offset-4" : ""}>{label}{extra}</span>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} label={label} title={title} />
    </div>
  );
}

/**
 * QuickBooks' full-screen invoice (/invoice): an Edit tab with the customer, terms, dates, lines, notes and attachments,
 * and a Payor view tab that shows the page the customer sees, with the panels that change it. RightTool's red extras are
 * kept: Export CSV, Paste Excel, the customer look-ups, Clear 0 Value Lines.
 */
export function InvoiceFormPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const services = useMemo(() => getServiceContainer(), []);
  const { customers, invoices, productsServices, estimates, loading, addCustomer, addInvoice, updateInvoice } = useSalesData();
  const attachments = useFormAttachments();
  const company = activeCompany?.label || activeCompany?.name || "";
  const txnId = params.get("txnId");
  const key = (name: string) => (activeCompany ? companyScopedKey(activeCompany.name, name) : `newgl:phase1:pending:${name}`);

  const [tab, setTab] = useState<"edit" | "payor">("edit");
  const [banner, setBanner] = useState(true);
  const [bandOpen, setBandOpen] = useState(true);
  // The Manage panel: shown or hidden from "Manage", on both tabs.
  const [panelOpen, setPanelOpen] = useState(false);
  const [customerId, setCustomerId] = useState(params.get("customer") ?? "");
  const [number, setNumber] = useState("");
  const [terms, setTerms] = useState("NET_30");
  const [invoiceDate, setInvoiceDate] = useState(() => localTodayIso());
  const [dueDate, setDueDate] = useState(() => dueDateForTerms(localTodayIso(), "NET_30") ?? localTodayIso());
  const [lines, setLines] = useState<DraftLine[]>([blankLine(1)]);
  const [taxRate, setTaxRate] = useState("");
  const [showTax, setShowTax] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [memo, setMemo] = useState("");
  const [statementMemo, setStatementMemo] = useState("");
  const [shipTo, setShipTo] = useState("");
  const [delivery, setDelivery] = useState<NonNullable<InvoiceDetails["delivery"]>>("NONE");
  const [template, setTemplate] = useState<NonNullable<InvoiceDetails["template"]>>("standard");
  const [discountOn, setDiscountOn] = useState(false);
  const [discount, setDiscount] = useState<Adj>(NO_ADJ);
  const [shippingOn, setShippingOn] = useState(false);
  const [shipping, setShipping] = useState("");
  const [depositOn, setDepositOn] = useState(false);
  const [deposit, setDeposit] = useState<Adj>(NO_ADJ);
  const [lateOn, setLateOn] = useState(false);
  const [lateFee, setLateFee] = useState<Adj>(NO_ADJ);
  const [progressOn, setProgressOn] = useState(false);
  const [estimateId, setEstimateId] = useState("");
  const [percentOf, setPercentOf] = useState("50");
  const [linked, setLinked] = useState<DraftLine[]>([]);
  const [showDefaults, setShowDefaults] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [payStatus, setPayStatus] = useState<PaymentStatus | null>(null);
  const [lookup, setLookup] = useState<"invoices" | "credits" | "notes" | null>(null);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  const loadedFor = useRef<string | null>(null);
  const dueTouched = useRef(false);
  const numberTyped = useRef(false);

  const [custom, setCustom] = usePersistedJSON<Record<CustomizationKey, boolean>>(key("invoice-customization"), DEFAULT_CUSTOMIZATION);
  const [defaultTemplate, setDefaultTemplate] = usePersistedJSON<"standard" | "modern">(key("invoice-default-template"), "standard");
  const [defaults, setDefaults] = usePersistedJSON<InvoiceDefaults>(key("invoice-defaults"), {});
  const defaultsApplied = useRef(false);
  const [savedRates] = useCompanyData<SalesTaxRate[]>(key("sales-tax-rates"), []);
  const show = { ...DEFAULT_CUSTOMIZATION, ...custom };

  useEffect(() => {
    void getPaymentStatus().then(setPayStatus).catch(() => setPayStatus(null));
  }, []);
  useEffect(() => {
    services.transactionService.listTransactions({}).then(setTxns).catch(() => setTxns([]));
  }, [services]);

  const editing = txnId ? invoices.find((i) => i.id === txnId) : undefined;
  // Fill the form once from the saved invoice being edited.
  useEffect(() => {
    if (!txnId || !editing || loadedFor.current === txnId) return;
    loadedFor.current = txnId;
    setCustomerId(editing.customerId);
    setNumber(editing.invoiceNumber ?? "");
    numberTyped.current = true;
    setInvoiceDate(editing.invoiceDate);
    setDueDate(editing.dueDate);
    dueTouched.current = true;
    setTerms(editing.details?.terms ?? "");
    setLines(toDraftLines(editing));
    setTaxRate(editing.taxRate ? String(editing.taxRate) : "");
    setInstructions(editing.details?.paymentInstructions ?? "");
    setMemo(editing.memo ?? "");
    setStatementMemo(editing.details?.statementMemo ?? "");
    setShipTo(editing.details?.shipTo ?? "");
    setDelivery(editing.details?.delivery ?? "NONE");
    setTemplate(editing.details?.template ?? "standard");
    setDiscountOn(Boolean(editing.details?.discount));
    setDiscount(adjFromSaved(editing.details?.discount));
    setShippingOn(Boolean(editing.details?.shippingFee));
    setShipping(editing.details?.shippingFee ? String(editing.details.shippingFee) : "");
    setDepositOn(Boolean(editing.details?.deposit));
    setDeposit(adjFromSaved(editing.details?.deposit));
    setLateOn(Boolean(editing.details?.lateFee));
    setLateFee(adjFromSaved(editing.details?.lateFee));
    void attachments.loadLinked(editing.postedTransactionId ?? editing.id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txnId, editing]);
  // "Copy to Invoice" from another form leaves its lines and memo behind (?copy=1); take them once.
  useEffect(() => {
    if (params.get("copy") !== "1") return;
    const draft = takeCopiedDocument(COPY_TO_KEYS.invoice);
    if (!draft) return;
    const copied = toDraftLines({ lines: draft.lines, amount: draft.amount });
    setLines(copied);
    setLinked(copied);
    setMemo(draft.memo);
    if (draft.customer) setCustomerId(draft.customer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A new invoice starts with the company's default template and the next number.
  useEffect(() => {
    if (!txnId) setTemplate(defaultTemplate);
  }, [txnId, defaultTemplate]);
  useEffect(() => {
    if (txnId || defaultsApplied.current) return;
    defaultsApplied.current = true;
    if (defaults.terms) { setTerms(defaults.terms); dueTouched.current = false; }
    if (defaults.paymentInstructions) setInstructions(defaults.paymentInstructions);
    if (defaults.memo) setMemo((current) => current || defaults.memo!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txnId]);
  const nextNumber = useMemo(() => {
    const numeric = invoices.map((i) => Number(i.invoiceNumber)).filter((n) => Number.isInteger(n) && n > 0);
    return String(numeric.length ? Math.max(...numeric) + 1 : 1001);
  }, [invoices]);
  useEffect(() => {
    if (!txnId && !numberTyped.current && !loading) setNumber(nextNumber);
  }, [txnId, loading, nextNumber]);

  const customer = customers.find((c) => c.id === customerId);
  // Choosing a customer brings their terms; the due date follows the terms until it is typed.
  useEffect(() => {
    if (txnId || !customer?.terms) return;
    setTerms(customer.terms);
  }, [txnId, customer?.id, customer?.terms]);
  useEffect(() => {
    if (dueTouched.current) return;
    const due = dueDateForTerms(invoiceDate, terms);
    if (due) setDueDate(due);
  }, [invoiceDate, terms]);

  const exempt = Boolean(customer?.taxExempt);
  const totals = draftTotals(lines, exempt ? "" : taxRate, {
    discount: discountOn ? (adjToSaved(discount) ?? undefined) : undefined,
    shippingFee: shippingOn && Number(shipping) > 0 ? Number(shipping) : undefined
  });
  const depositDue = depositOn && Number(deposit.value) > 0 ? Math.min(totals.total, deposit.type === "PERCENT" ? Math.round(totals.total * Number(deposit.value)) / 100 : Number(deposit.value)) : 0;
  const customerOptions = customers.map((c) => ({ value: c.id, label: c.name }));
  const options = productsServices.filter((p) => p.status === "ACTIVE").map((p) => ({ value: p.id, label: p.name, rightLabel: p.type === "SERVICE" ? "Service" : "Product" }));
  const taxVisible = showTax || Number(taxRate) > 0;

  const updateLine = (id: number, patch: Partial<DraftLine>) => setLines((current) => current.map((l) => (l.id === id ? withQtyRate(l, patch) : l)));
  // RIGHTTOOL #43 Transaction Item Lock
  // RightTool "Transaction Item Lock": a locked line keeps its description, quantity and rate when the item changes.
  const [lockedLines, setLockedLines] = useState<Set<number>>(new Set());
  const toggleLock = (id: number) => setLockedLines((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const copyRow = (line: DraftLine) => setLines((cur) => { const i = cur.findIndex((l) => l.id === line.id); return [...cur.slice(0, i + 1), { ...line, id: Math.max(0, ...cur.map((l) => l.id)) + 1 }, ...cur.slice(i + 1)]; });
  function pickItem(line: DraftLine, productServiceId: string) {
    if (lockedLines.has(line.id)) { updateLine(line.id, { productServiceId }); return; }
    const item = productsServices.find((p) => p.id === productServiceId);
    const rate = item?.salesPrice != null ? String(item.salesPrice) : line.rate;
    updateLine(line.id, { productServiceId, description: line.description || (item?.description ?? item?.name ?? ""), qty: line.qty || "1", rate, taxable: Boolean(item?.taxable) });
  }
  const addLine = () => setLines((current) => [...current, blankLine(Math.max(0, ...current.map((l) => l.id)) + 1)]);
  // RIGHTTOOL #114 Clear Zero Lines Button
  const clearZero = () => setLines((current) => {
    const kept = current.filter((l) => Number(l.amount) > 0 || l.productServiceId || l.description);
    return kept.length ? kept : [blankLine(1)];
  });

  /** Run Price Rules: each line with a product takes that product's sales price again. */
  function runPriceRules() {
    const price = (l: DraftLine) => productsServices.find((p) => p.id === l.productServiceId)?.salesPrice;
    const stale = lines.filter((l) => price(l) != null && Number(l.rate) !== price(l));
    setLines((current) => current.map((l) => (price(l) != null && Number(l.rate) !== price(l) ? withQtyRate({ ...l, qty: l.qty || "1" }, { rate: String(price(l)) }) : l)));
    toast({ variant: stale.length ? "success" : "info", title: stale.length ? `Updated the price on ${stale.length} line${stale.length === 1 ? "" : "s"}` : "Every line already has its current price", description: stale.length ? "From your Products and services list." : undefined });
  }
  /** Clear Linked Lines: removes the lines that came from the copied document, remembering them. */
  function clearLinked() {
    const ids = new Set(linked.map((l) => l.id));
    setLines((current) => {
      const kept = current.filter((l) => !ids.has(l.id));
      return kept.length ? kept : [blankLine(1)];
    });
  }
  /** Recreate Lines: puts the copied document's lines back, replacing any that are still there. */
  function recreateLinked() {
    const ids = new Set(linked.map((l) => l.id));
    setLines((current) => {
      const others = current.filter((l) => !ids.has(l.id) && (l.productServiceId || l.description || Number(l.amount) > 0));
      return [...linked, ...others.map((l, i) => ({ ...l, id: Math.max(0, ...linked.map((x) => x.id)) + i + 1 }))];
    });
  }
  /** Progress invoicing: bill a share of one of the customer's estimates. */
  function applyEstimate() {
    const estimate = estimates.find((e) => e.id === estimateId);
    const percent = Number(percentOf);
    if (!estimate || !(percent > 0 && percent <= 100)) return toast({ variant: "error", title: "Choose an estimate and a percent between 1 and 100" });
    const base = toDraftLines({ lines: estimate.lines, amount: estimate.amount, productServiceId: estimate.productServiceId });
    setLines(base.map((l) => ({ ...l, description: `${l.description ? `${l.description} ` : ""}(${percent}% of estimate ${estimate.estimateNumber ?? ""})`.trim(), amount: (Math.round(Number(l.amount) * percent) / 100).toFixed(2), rate: l.rate !== "" ? String(Math.round(Number(l.rate) * percent) / 100) : "" })));
    if (estimate.taxRate) setTaxRate(String(estimate.taxRate));
    toast({ variant: "success", title: `Filled in ${percent}% of estimate ${estimate.estimateNumber ?? ""}`.trim() });
  }

  function exportCsv() {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const name = (id: string) => productsServices.find((p) => p.id === id)?.name ?? "";
    const rows = [["Product/Service", "Description", "Qty", "Rate", "Amount"], ...lines.filter((l) => l.productServiceId || l.description || l.amount).map((l) => [name(l.productServiceId), l.description, l.qty, l.rate, l.amount])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(escape).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "invoice-lines.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  // Paste Excel: tab or comma rows from the clipboard, as Product/Service, Description, Qty, Rate.
  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      const rows = text.split(/\r?\n/).filter((r) => r.trim()).map((r) => r.split(r.includes("\t") ? "\t" : ","));
      if (rows.length === 0) return toast({ variant: "info", title: "The clipboard is empty" });
      setLines(
        rows.map(([product = "", description = "", qty = "", rate = ""], index) => {
          const match = productsServices.find((p) => p.name.toLowerCase() === product.trim().toLowerCase());
          const q = qty.replace(/[$,]/g, "").trim();
          const r = rate.replace(/[$,]/g, "").trim();
          return { ...blankLine(index + 1), productServiceId: match?.id ?? "", description: description.trim() || (match ? "" : product.trim()), qty: q, rate: r, amount: q && r ? ((Number(q) || 0) * (Number(r) || 0)).toFixed(2) : "" };
        })
      );
    } catch {
      toast({ variant: "error", title: "Couldn't read the clipboard", description: "Allow clipboard access and try again." });
    }
  }

  /** Saves the invoice (new or edited). Returns it, or null when something needs fixing first. */
  async function persist(): Promise<Invoice | null> {
    setError("");
    const saved = toDocumentLines(lines);
    if (!customerId.trim()) {
      setError("Choose a customer.");
      return null;
    }
    if (saved.length === 0) {
      setError("Add at least one line with an amount above zero.");
      return null;
    }
    setSaving(true);
    try {
      let id = customerId;
      if (!customers.some((c) => c.id === id)) {
        const existing = customers.find((c) => c.name.toLowerCase() === id.trim().toLowerCase());
        id = existing ? existing.id : await addCustomer(id.trim());
        setCustomerId(id);
      }
      const details: InvoiceDetails = {
        ...(terms ? { terms } : {}),
        ...(instructions.trim() ? { paymentInstructions: instructions.trim() } : {}),
        ...(statementMemo.trim() ? { statementMemo: statementMemo.trim() } : {}),
        ...(shipTo.trim() ? { shipTo: shipTo.trim() } : {}),
        delivery,
        template,
        ...(discountOn && adjToSaved(discount) ? { discount: adjToSaved(discount) } : {}),
        ...(shippingOn && Number(shipping) > 0 ? { shippingFee: Number(shipping) } : {}),
        ...(depositOn && adjToSaved(deposit) ? { deposit: adjToSaved(deposit) } : {}),
        ...(lateOn && adjToSaved(lateFee) ? { lateFee: adjToSaved(lateFee) } : {})
      };
      const input = { customerId: id, invoiceNumber: number.trim() || undefined, invoiceDate, dueDate, lines: saved, taxRate: !exempt && Number(taxRate) > 0 ? Number(taxRate) : 0, memo: memo.trim() || undefined, details };
      const invoice = editing ? await updateInvoice(editing.id, input) : await addInvoice(input);
      await attachments.linkTo(invoice.postedTransactionId ?? invoice.id).catch(() => toast({ variant: "error", title: "Saved, but the attachments could not be linked" }));
      return invoice;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save this invoice.";
      setError(message);
      // The message above sits at the bottom of a long form; a toast is seen wherever you are.
      toast({ variant: "error", title: "Could not save this invoice", description: message });
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function save(after: "stay" | "close" | "new") {
    const invoice = await persist();
    if (!invoice) return;
    toast({ variant: "success", title: "Invoice saved" });
    if (after === "close") return leaveFormPage(router);
    if (after === "new") return window.location.assign("/invoice");
    if (!txnId) router.replace(`/invoice?txnId=${invoice.id}`);
  }

  async function postedHtml(invoice: Invoice) {
    if (!invoice.postedTransactionId) throw new Error("This invoice has no posted entry to print yet.");
    const [txn, accounts] = await Promise.all([services.transactionService.getTransactionById(invoice.postedTransactionId), services.accountService.listAccounts()]);
    return transactionPrintHtml(txn, accounts, company, "document", new Map(productsServices.map((p) => [p.id, p.name])));
  }
  async function printOrDownload() {
    const invoice = await persist();
    if (!invoice) return;
    try {
      printHtml(await postedHtml(invoice));
      if (!txnId) router.replace(`/invoice?txnId=${invoice.id}`);
    } catch (err) {
      toast({ variant: "error", title: "Could not print", description: err instanceof Error ? err.message : undefined });
    }
  }
  async function reviewAndSend() {
    const invoice = await persist();
    if (!invoice) return;
    try {
      const html = await postedHtml(invoice);
      setEmailRequest({
        kind: "INVOICE",
        relatedId: invoice.id,
        to: customer?.email ?? "",
        subject: `Invoice ${invoice.invoiceNumber ?? ""} from ${company}`.replace("  ", " "),
        message: `Hi ${customer?.name ?? ""},\n\nHere's your invoice ${invoice.invoiceNumber ?? ""} for ${money(invoice.amount)}, due ${invoice.dueDate}.\n\nThank you for your business.`,
        summary: `Invoice ${invoice.invoiceNumber ?? ""}, ${money(invoice.amount)}`,
        html
      });
      if (!txnId) router.replace(`/invoice?txnId=${invoice.id}`);
    } catch (err) {
      toast({ variant: "error", title: "Could not prepare the email", description: err instanceof Error ? err.message : undefined });
    }
  }

  const customerInvoices = invoices.filter((i) => i.customerId === customerId).sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)).slice(0, 5);
  const appliedPayments = useMemo(() => new Set(invoices.flatMap((i) => i.payments.map((p) => p.transactionId))), [invoices]);
  const customerCredits = txns.filter((t) => t.status !== "VOIDED" && t.payee === customer?.name && (t.type === "CREDIT_MEMO" || (t.type === "RECEIVE_PAYMENT" && !appliedPayments.has(t.id))));
  const amountOf = (t: Transaction) => t.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0);

  const toolbar = (
    <>
      <button type="button" onClick={exportCsv} className={RT_TOOLBAR_LINK}>Export CSV</button>
      <button type="button" onClick={() => void pasteFromClipboard()} className={`${RT_TOOLBAR_LINK} mr-2`}>Paste Excel</button>
    </>
  );

  const footer = (
    <>
      <span className="w-40" />
      <button type="button" disabled={saving} onClick={() => void printOrDownload()} className="text-lg text-[#0b5d4b] hover:underline disabled:opacity-60 dark:text-[var(--color-link-action)]">Print or download</button>
      <div className="flex items-center gap-3">
        <div className="inline-flex">
          <Button variant="secondary" className="!rounded-r-none" disabled={saving} onClick={() => void save("stay")}>{saving ? "Saving..." : "Save"}</Button>
          <DropdownMenu
            align="right"
            items={[
              { label: "Save and close", onSelect: () => void save("close") },
              { label: "Save and new", onSelect: () => void save("new") }
            ]}
            trigger={(props) => (
              <Button {...props} variant="secondary" aria-label="More save options" className="!min-w-0 !rounded-l-none border-l-0 px-2"><ChevronDown className="h-4 w-4" aria-hidden="true" /></Button>
            )}
          />
        </div>
        {externalServices.email ? (
          <div className="inline-flex">
            <Button variant="primary" title="Edit the email you'll send with the invoice attached, add recipients, and review what the email will look like." className="!rounded-r-none" disabled={saving} onClick={() => void reviewAndSend()}>Review and send</Button>
            <DropdownMenu
              align="right"
              items={[
                { label: "Send and close", onSelect: () => void reviewAndSend() },
                { label: "Print and close", onSelect: () => void printOrDownload() }
              ]}
              trigger={(props) => (
                <Button {...props} variant="primary" aria-label="More send options" className="!min-w-0 !rounded-l-none border-l border-l-white/30 px-2"><ChevronDown className="h-4 w-4" aria-hidden="true" /></Button>
              )}
            />
          </div>
        ) : (
          <div className="inline-flex">
            <Button variant="primary" className="!rounded-r-none" disabled={saving} onClick={() => void save("close")}>Save and close</Button>
            <DropdownMenu
              align="right"
              items={[
                { label: "Print and close", onSelect: () => void printOrDownload() },
                { label: "Send (email isn't switched on yet)", onSelect: () => undefined, disabled: true }
              ]}
              trigger={(props) => (
                <Button {...props} variant="primary" aria-label="More options" className="!min-w-0 !rounded-l-none border-l border-l-white/30 px-2"><ChevronDown className="h-4 w-4" aria-hidden="true" /></Button>
              )}
            />
          </div>
        )}
      </div>
    </>
  );

  const balanceDue = editing ? editing.openBalance : totals.total;
  const brands = <div className="mt-2"><BrandLogos /></div>;
  const paymentsReady = Boolean(payStatus?.connected && payStatus.chargesEnabled);

  const sidePanel = (
    <div inert={!panelOpen} aria-hidden={!panelOpen} className={`shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out ${panelOpen ? "w-[500px]" : "w-0"}`}>
          <aside className="h-full w-[500px] space-y-10 border-l border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-6">
            <div className="flex items-start justify-between">
              <div><h2 className="text-2xl text-[var(--color-text-global)]">Invoice {number}</h2><button type="button" onClick={() => setShowDefaults(true)} className="mt-2 block text-base text-[var(--color-link-action)] hover:underline">Edit default settings</button></div>
              <button type="button" aria-label="Close panel" onClick={() => setPanelOpen(false)}><X className="h-6 w-6" aria-hidden="true" /></button>
            </div>
            <Accordion title="Customization">
              <ToggleRow label="Ship to" checked={show.shipTo} onChange={(v) => setCustom({ ...show, shipTo: v })} />
              <ToggleRow label="Service date" hint checked={show.serviceDate} onChange={(v) => setCustom({ ...show, serviceDate: v })} />
              <ToggleRow label="Product/service" hint checked={show.productService} onChange={(v) => setCustom({ ...show, productService: v })} />
              <ToggleRow label="SKU" hint checked={show.sku} onChange={(v) => setCustom({ ...show, sku: v })} />
              <ToggleRow label="Total" hint checked={show.total} onChange={(v) => setCustom({ ...show, total: v })} />
              <ToggleRow label="Invoiced" hint checked={show.invoiced} onChange={(v) => setCustom({ ...show, invoiced: v })} />
              <ToggleRow label="Remaining" hint checked={show.remaining} onChange={(v) => setCustom({ ...show, remaining: v })} />
              <div className="mt-3 flex items-center justify-between border-t border-[var(--color-divider-tertiary)] pt-4"><b className="text-lg text-[var(--color-text-global)]">Custom fields</b><button type="button" onClick={() => window.open("/all-apps/customer-hub/customers", "_blank")} className="text-base text-[var(--color-link-action)] hover:underline">Manage</button></div>
            </Accordion>
            <Accordion title="Payment methods">
              <p className="text-base text-[var(--color-text-global)]">Accept cards, bank transfers, and more to get paid faster online.</p>
              <div className="my-5"><BrandLogos small /></div>
              <Button variant="secondary" className="w-full" disabled={!externalServices.payments} title={externalServices.payments ? undefined : OFF_REASON.payments} onClick={() => router.push("/paymentsactivation?p_prioritycode=getpaidonline")}>{paymentsReady ? "Manage" : "Get started"}</Button>
            </Accordion>
            <Accordion title="Payment options">
              <ToggleRow label="Deposit" checked={depositOn} onChange={(v) => { setDepositOn(v); if (!v) setDeposit(NO_ADJ); }} />
              <ToggleRow label="Discount" checked={discountOn} onChange={(v) => { setDiscountOn(v); if (!v) setDiscount(NO_ADJ); }} />
              <ToggleRow label="Shipping fee" checked={shippingOn} onChange={(v) => { setShippingOn(v); if (!v) setShipping(""); }} />
              <ToggleRow label="Late fees" checked={lateOn} onChange={(v) => { setLateOn(v); if (!v) setLateFee(NO_ADJ); }} />
              {lateOn ? (
                <div className="mb-2 mt-1 rounded border border-[var(--color-divider-tertiary)] p-3 text-base text-[var(--color-text-global)]">
                  <p className="mb-2">Charge a late fee after the due date:</p>
                  <AdjustmentInput label="Late fee" adj={lateFee} onChange={setLateFee} />
                  <p className="mt-2 text-sm text-[var(--color-text-primary)]">The fee is stated on the invoice. It is not added to the balance for you.</p>
                </div>
              ) : null}
              <p className="mt-3 rounded bg-[#e1ecfa] px-4 py-3 text-base text-[#262a2e]">You can make changes in your default settings or customize them in Customers.</p>
            </Accordion>
            <Accordion title="Design">
              <div className="flex items-center justify-between"><b className="text-lg text-[var(--color-text-global)]">Modernized template</b><button type="button" onClick={() => { setDefaultTemplate("modern"); toast({ variant: "success", title: "Modern is now the default" }); }} className="text-base text-[var(--color-link-action)] hover:underline">Make default</button></div>
              <label className="my-4 flex items-center gap-3 text-lg text-[var(--color-text-global)]"><input type="radio" name="tpl" checked={template === "modern"} onChange={() => setTemplate("modern")} className="h-5 w-5 accent-[#2d6b5a]" />Modern</label>
              <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] pt-4"><b className="text-lg text-[var(--color-text-global)]">Other templates</b><button type="button" onClick={() => { setDefaultTemplate("standard"); toast({ variant: "success", title: "Standard is now the default" }); }} className="text-base text-[var(--color-link-action)] hover:underline">Make default</button></div>
              <label className="mt-4 flex items-center gap-3 text-lg text-[var(--color-text-global)]"><input type="radio" name="tpl" checked={template === "standard"} onChange={() => setTemplate("standard")} className="h-5 w-5 accent-[#2d6b5a]" />Standard</label>
            </Accordion>
            <Accordion title="Progress invoicing">
              <ToggleRow label="Send multiple, partial invoices against an estimate." checked={progressOn} onChange={setProgressOn} />
              {progressOn ? (
                <div className="mt-2 space-y-3 text-base text-[var(--color-text-global)]">
                  <Select label="Estimate" value={estimateId} onChange={setEstimateId} options={estimates.filter((e) => !customerId || e.customerId === customerId).map((e) => ({ value: e.id, label: `${e.estimateNumber ?? "Estimate"} · ${money(e.amount)}` }))} placeholder="Choose an estimate" allowCustomValue={false} />
                  <label className="flex items-center gap-2">Invoice <span className="w-24"><NumberField aria-label="Percent of the estimate" value={percentOf} onChange={(e) => setPercentOf(e.target.value)} /></span> % of it</label>
                  <Button variant="secondary" className="w-full" onClick={applyEstimate}>Fill in the lines</Button>
                </div>
              ) : null}
            </Accordion>
            <Accordion title="Scheduling">
              <p className="flex items-center gap-3 text-lg font-semibold text-[var(--color-text-global)]">Recurring payment <span className="rounded bg-[#c2338a] px-2 py-0.5 text-xs font-semibold text-white">NEW</span></p>
              <ToggleRow label="Make a recurring payment" hint checked={false} onChange={() => window.open(`/salesreceipt?recurring=1${customer ? `&customer=${encodeURIComponent(customer.name)}` : ""}`, "_blank")} />
              <p className="mt-2 text-lg font-semibold text-[var(--color-text-global)]">More options</p>
              <ToggleRow label="Print later" checked={delivery === "PRINT_LATER"} onChange={(v) => setDelivery(v ? "PRINT_LATER" : "NONE")} />
              <ToggleRow label="Send later" checked={delivery === "SEND_LATER"} onChange={(v) => setDelivery(v ? "SEND_LATER" : "NONE")} />
              <div className="mt-3 flex items-center justify-between border-t border-[var(--color-divider-tertiary)] pt-4"><b className="text-lg text-[var(--color-text-global)]">Automatic invoice reminders</b><span className="text-base text-[var(--color-link-action)] opacity-70" title="Not available yet">Manage</span></div>
              <div className="flex justify-between py-2 text-base text-[var(--color-text-global)]"><span className="underline decoration-dotted underline-offset-4">Email Reminders</span><b>Off</b></div>
            </Accordion>
          </aside>
    </div>
  );


  return (
    <FullScreenFormShell title={`Invoice ${number}`} onClose={() => leaveFormPage(router)} toolbar={toolbar} hideSettings footer={footer}>
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      <div className="flex items-center justify-between border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-6">
        <div className="flex gap-2">
          {(["edit", "payor"] as const).map((id) => (
            <button key={id} type="button" title={id === "edit" ? "Make edits, then preview what your customer will see." : "See what it's like to pay online: a link on the invoice takes your customer to a secure payment portal to protect their info."} onClick={() => setTab(id)} className={`border-b-4 px-4 py-4 text-lg ${tab === id ? "border-[#2d6b5a] text-[var(--color-text-global)]" : "border-transparent text-[var(--color-text-primary)]"}`}>
              {id === "edit" ? "Edit" : "Payor view"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-6 text-lg text-[var(--color-text-global)]">
          <button type="button" title="Open the panel to change the look and feel, or organize what shows up on your invoice." aria-pressed={panelOpen} onClick={() => setPanelOpen((v) => !v)} className="flex items-center gap-2 rounded px-2 py-1 hover:underline"><Settings className="h-5 w-5" aria-hidden="true" />Manage</button>
          <FeedbackButton className="flex items-center gap-2 hover:underline">Feedback</FeedbackButton>
        </div>
      </div>

      <div className="flex min-h-full">
      <div className="min-w-0 flex-1">
      {tab === "edit" ? (
        <div className="px-6 pb-10 pt-6">
          {banner ? (
            <div className="mb-8 flex items-center justify-between rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-5 py-4 text-base text-[var(--color-text-global)]">
              <span className="flex items-start gap-3"><span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2f6fd0] text-[13px] font-bold leading-none text-white">i</span><span>We made changes to how Invoices look onscreen so you can focus on entering data. There&apos;s no change to your PDF and email. To preview them, select <b>Print or download</b> or <b>Review and send</b>.</span></span>
              <button type="button" aria-label="Dismiss" onClick={() => setBanner(false)}><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
          ) : null}

          <div className="rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]">
            <div className="flex items-start justify-between px-8 pb-6 pt-8">
              <div>
                <p className="text-lg"><span className="font-semibold text-[var(--color-text-global)]">Online payments</span> {paymentsReady ? <span className="ml-3 text-[var(--color-positive)]">On</span> : <button type="button" onClick={() => router.push("/paymentsactivation?p_prioritycode=getpaidonline")} className="ml-3 font-semibold text-[var(--color-link-action)] hover:underline">Get started</button>}</p>
                {brands}
              </div>
              <p className="pt-4 text-base text-[var(--color-text-global)]">Balance due (hidden): <b>{money(balanceDue)}</b></p>
            </div>

            {bandOpen ? (
              <div className="relative flex flex-wrap gap-10 bg-[var(--color-container-background-accent)] px-8 pb-12 pt-8">
                <div className="w-[340px]">
                  <Select label="" value={customerId} onChange={setCustomerId} options={customerOptions} placeholder="Add customer" allowCustomValue onAddNew={() => undefined} addNewLabel="+ Add new customer" />
                  {customer ? (
                    <div className="mt-4 space-y-1 text-base text-[var(--color-text-primary)]">
                      {customer.email ? <p>{customer.email}</p> : null}
                      {[customer.street1, customer.city, customer.state, customer.zip].filter(Boolean).length ? <p>{[customer.street1, customer.city, customer.state, customer.zip].filter(Boolean).join(", ")}</p> : null}
                    </div>
                  ) : (
                    <div className="mt-6 space-y-3" aria-hidden="true">
                      {[100, 70, 45].map((w) => <div key={w} className="h-3 rounded-full bg-[var(--color-divider-tertiary)]" style={{ width: `${w}%` }} />)}
                    </div>
                  )}
                  {show.shipTo ? (
                    <div className="mt-4"><Textarea label="Ship to" value={shipTo} onChange={(e) => setShipTo(e.target.value)} rows={3} /></div>
                  ) : null}
                </div>

                <div className="relative w-[320px] self-start">
                  {/* RIGHTTOOL #224 Last Invoices Link */}
                  <button type="button" onClick={() => setLookup(lookup === "invoices" ? null : "invoices")} className={`${RT_LINK} underline`}>Last Invoices for this Customer</button>
                  {lookup === "invoices" ? (
                    <div className="my-2 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow">
                      <div className="flex justify-between"><b className="text-[var(--color-text-global)]">Last Invoices</b><button type="button" aria-label="Close" onClick={() => setLookup(null)}><X className="h-4 w-4" aria-hidden="true" /></button></div>
                      {!customerId ? <p className="mt-1 text-[var(--color-text-primary)]">Select a customer first.</p> : customerInvoices.length === 0 ? <p className="mt-1 text-[var(--color-text-primary)]">No invoices for this customer yet.</p> : customerInvoices.map((i) => (
                        <a key={i.id} href={`/invoice?txnId=${i.id}`} target="_blank" rel="noreferrer" className="mt-1 flex justify-between text-sm text-[var(--color-link-action)] hover:underline"><span>#{i.invoiceNumber} · {i.invoiceDate}</span><span>{money(i.amount)} · {i.status === "PAID" ? "Paid" : i.openBalance > 0 ? "Open" : "Paid"}</span></a>
                      ))}
                    </div>
                  ) : null}
                  {/* RIGHTTOOL #261 Customer Credits & Notes Link */}
                  <button type="button" onClick={() => setLookup(lookup === "credits" ? null : "credits")} className={RT_LINK}>Customer Credits</button>
                  {lookup === "credits" ? (
                    <div className="my-2 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow">
                      <div className="flex justify-between"><b className="text-[var(--color-text-global)]">Customer Credits</b><button type="button" aria-label="Close" onClick={() => setLookup(null)}><X className="h-4 w-4" aria-hidden="true" /></button></div>
                      {!customerId ? <p className="mt-1 text-[var(--color-text-primary)]">Select a customer first.</p> : customerCredits.length === 0 ? <p className="mt-1 text-[var(--color-text-primary)]">No credits or unapplied payments.</p> : customerCredits.map((t) => (
                        <p key={t.id} className="mt-1 flex justify-between text-sm text-[var(--color-text-global)]"><span>{t.type === "CREDIT_MEMO" ? "Credit memo" : "Unapplied payment"} · {t.transactionDate}</span><span>{money(amountOf(t))}</span></p>
                      ))}
                    </div>
                  ) : null}
                  <button type="button" onClick={() => setLookup(lookup === "notes" ? null : "notes")} className={RT_LINK}>Customer Notes</button>
                  {lookup === "notes" ? (
                    <div className="my-2 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow">
                      <div className="flex justify-between"><b className="text-[var(--color-text-global)]">Customer Notes</b><button type="button" aria-label="Close" onClick={() => setLookup(null)}><X className="h-4 w-4" aria-hidden="true" /></button></div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-text-primary)]">{!customerId ? "Select a customer first." : customer?.notes || "No notes for this customer."}</p>
                    </div>
                  ) : null}
                  <button type="button" disabled={!customer} onClick={() => customer && window.open(`/customerdetail?nameId=${encodeURIComponent(customer.id)}`, "_blank")} className={RT_LINK}>Payee Details</button>
                </div>

                <div className="w-[325px]">
                  <label className={LABEL} htmlFor="inv-no">Invoice no.</label>
                  <InputField id="inv-no" value={number} onChange={(e) => { numberTyped.current = true; setNumber(e.target.value); }} />
                  <label className={`${LABEL} mt-4`}>Terms</label>
                  <Select label="" value={terms} onChange={(v) => { dueTouched.current = false; setTerms(v); }} options={BILL_TERMS.map((t) => ({ value: t.value, label: t.label }))} placeholder="" allowCustomValue={false} />
                  <label className={`${LABEL} mt-4`} htmlFor="inv-date">Invoice date</label>
                  <DateField id="inv-date" value={invoiceDate} onChange={setInvoiceDate} />
                  <label className={`${LABEL} mt-4`} htmlFor="inv-due">Due date</label>
                  <DateField id="inv-due" value={dueDate} onChange={(v) => { dueTouched.current = true; setDueDate(v); }} />
                </div>
                <button type="button" aria-label="Collapse" onClick={() => setBandOpen(false)} className="absolute -bottom-4 left-1/2 z-10 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]"><ChevronUp className="h-5 w-5" aria-hidden="true" /></button>
              </div>
            ) : (
              <div className="relative bg-[var(--color-container-background-accent)] px-8 py-4 text-base text-[var(--color-text-global)]">
                {customer?.name ?? "No customer yet"} · Invoice {number} · Due {dueDate}
                <button type="button" aria-label="Expand" onClick={() => setBandOpen(true)} className="absolute -bottom-4 left-1/2 z-10 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]"><ChevronDown className="h-5 w-5" aria-hidden="true" /></button>
              </div>
            )}

            <div className="px-8 pb-8 pt-12">
              <h2 className="mb-6 text-xl font-semibold text-[var(--color-text-global)]">Product or service</h2>
              <div className="mb-1 flex justify-end gap-3 text-[var(--color-text-global)]">
                <button type="button" aria-label="Edit totals and tax" title="Edit totals and tax" onClick={() => setShowTax((v) => !v)} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)]"><SquarePen className="h-5 w-5" aria-hidden="true" /></button>
                <button type="button" aria-label="Paste from Excel" title="Paste from Excel" onClick={() => void pasteFromClipboard()} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)]"><ClipboardPaste className="h-5 w-5" aria-hidden="true" /></button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-left text-base">
                  <thead>
                    <tr className="border-b border-[var(--color-divider-tertiary)] text-[var(--color-text-global)]">
                      <th className="w-12 border-x border-dashed border-[var(--color-divider-tertiary)]" /><th className="w-10 border-r border-dashed border-[var(--color-divider-tertiary)] py-3 pl-2 font-semibold">#</th>
                      {show.productService ? <th className="border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 font-semibold">Product/service</th> : null}
                      {show.sku ? <th className="w-28 border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 font-semibold">SKU</th> : null}
                      {show.serviceDate ? <th className="border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 font-semibold">Service date</th> : null}
                      <th className="border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 font-semibold">Description</th>
                      <th className="w-24 border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 text-right font-semibold">Qty</th>
                      <th className="w-32 border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 text-right font-semibold">Rate</th>
                      <th className="w-36 border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-3 text-right font-semibold">Amount</th>
                      {taxVisible ? <th className="w-16 border-r border-dashed border-[var(--color-divider-tertiary)] py-3 text-center font-semibold">Tax</th> : null}
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, index) => (
                      <tr key={line.id} className="border-b border-dashed border-[var(--color-divider-tertiary)] align-middle">
                        <td className="border-x border-dashed border-[var(--color-divider-tertiary)] py-2 text-center text-[var(--color-icon-secondary)]"><GripVertical className="h-5 w-5" aria-hidden="true" /></td>
                        <td className="border-r border-dashed border-[var(--color-divider-tertiary)] py-2 pl-2 text-[var(--color-text-primary)]">{index + 1}</td>
                        {show.productService ? <td className="[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)] min-w-[220px] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2"><Select label="" value={line.productServiceId} onChange={(v) => pickItem(line, v)} options={options} placeholder="" allowCustomValue={false} menuInPortal /></td> : null}
                        {show.sku ? <td className="border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2 text-[var(--color-text-primary)]">{productsServices.find((p) => p.id === line.productServiceId)?.sku ?? ""}</td> : null}
                        {show.serviceDate ? <td className="[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)] w-44 border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2"><DateField value={line.serviceDate ?? ""} onChange={(v) => updateLine(line.id, { serviceDate: v })} /></td> : null}
                        <td className="[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)] min-w-[240px] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2"><input aria-label={`Line ${index + 1} description`} className={CELL} value={line.description} onChange={(e) => updateLine(line.id, { description: e.target.value })} /></td>
                        <td className="[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2"><NumberField aria-label={`Line ${index + 1} quantity`} value={line.qty} onChange={(e) => updateLine(line.id, { qty: e.target.value })} /></td>
                        <td className="[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2"><NumberField aria-label={`Line ${index + 1} rate`} currency value={line.rate} onChange={(e) => updateLine(line.id, { rate: e.target.value })} /></td>
                        <td className="[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2"><NumberField aria-label={`Line ${index + 1} amount`} currency value={line.amount} onChange={(e) => updateLine(line.id, { amount: e.target.value })} /></td>
                        {taxVisible ? <td className="border-r border-dashed border-[var(--color-divider-tertiary)] py-2 text-center"><input type="checkbox" aria-label={`Line ${index + 1} taxable`} checked={line.taxable} onChange={(e) => { updateLine(line.id, { taxable: e.target.checked }); if (e.target.checked) setShowTax(true); }} /></td> : null}
                        <td className="py-2"><button type="button" aria-label={lockedLines.has(line.id) ? `Unlock line ${index + 1}` : `Lock line ${index + 1}`} title="Lock: keep the description, qty and rate when the item changes" onClick={() => toggleLock(line.id)} className="mr-2 text-[var(--color-icon-secondary)]">{lockedLines.has(line.id) ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}</button><button type="button" aria-label={`Copy line ${index + 1}`} title="Copy this row" onClick={() => copyRow(line)} className="mr-2 text-[var(--color-icon-secondary)]"><Copy className="h-4 w-4" aria-hidden="true" /></button><button type="button" aria-label={`Delete line ${index + 1}`} onClick={() => setLines((c) => (c.length > 1 ? c.filter((l) => l.id !== line.id) : [blankLine(1)]))} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 border-b border-[var(--color-divider-tertiary)] pb-6">
                <div className="flex flex-wrap items-center gap-3 px-3">
                  <div className="inline-flex">
                    <button type="button" onClick={addLine} className={`${PILL} rounded-r-none`}>Add product or service</button>
                    <DropdownMenu align="left" items={[{ label: "Add 5 lines", onSelect: () => { for (let i = 0; i < 5; i += 1) addLine(); } }]} trigger={(props) => <button {...props} type="button" aria-label="More add options" className={`${PILL} rounded-l-none border-l border-white`}><ChevronDown className="h-4 w-4" aria-hidden="true" /></button>} />
                  </div>
                  <button type="button" onClick={() => setLines([blankLine(1)])} className={PILL}>Clear all lines</button>
                  <button type="button" disabled={linked.length === 0} title={linked.length ? "Remove the lines that were copied from another document. You can bring them back with Recreate Lines." : "Only lines copied from another document are linked."} onClick={clearLinked} className={`${RT_PILL} ml-4`}>Clear Linked Lines (Keep Link)</button>
                  <button type="button" title="Give every line its product's current sales price again." onClick={runPriceRules} className={RT_PILL}>Run Price Rules</button>
                  <button type="button" disabled={linked.length === 0} title={linked.length ? "Put the copied document's lines back." : "Only lines copied from another document are linked."} onClick={recreateLinked} className={RT_PILL}>Recreate Lines (Keep Link on Transaction)</button>
                </div>
                <button type="button" onClick={clearZero} className="mt-3 px-6 text-sm text-[var(--color-text-global)] hover:underline">Clear 0 Value Lines</button>
              </div>

              <div className="mt-8 flex flex-wrap justify-between gap-10">
                <div className="w-[548px] max-w-full space-y-6">
                  <div>
                  <label className="mb-1 block text-base font-semibold text-[var(--color-text-global)]">Payment instructions</label>
                  <Textarea aria-label="Payment instructions" placeholder="Tell your customer how you want to get paid." value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4} />
                  </div>
                  <div>
                  <label className="mb-1 block text-base font-semibold text-[var(--color-text-global)]">Note to customer</label>
                  <Textarea aria-label="Note to customer" placeholder="Thank you for your business." value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
                  </div>
                  <div>
                  <label className="mb-1 block text-base font-semibold text-[var(--color-text-global)]">Memo on statement (hidden)</label>
                  <Textarea aria-label="Memo on statement (hidden)" placeholder="This memo will not show up on your invoice, but will appear on the statement." value={statementMemo} onChange={(e) => setStatementMemo(e.target.value)} rows={3} />
                  </div>
                  <AttachmentsField attachments={attachments} formLabel="invoice" />
                </div>
                <div className="w-[420px] max-w-full self-start text-base text-[var(--color-text-global)]">
                  <div className="flex justify-between py-2"><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>
                  {discountOn ? (
                    <div className="flex items-center justify-between gap-3 py-2"><span>Discount</span><span className="flex items-center gap-3"><AdjustmentInput label="Discount" adj={discount} onChange={setDiscount} />-{money(totals.discount)}</span></div>
                  ) : null}
                  {shippingOn ? (
                    <div className="flex items-center justify-between gap-3 py-2"><span>Shipping</span><span className="flex items-center gap-3"><span className="w-28"><NumberField aria-label="Shipping fee" currency placeholder="0.00" value={shipping} onChange={(e) => setShipping(e.target.value)} /></span>{money(totals.shipping)}</span></div>
                  ) : null}
                  {taxVisible ? (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <span className="flex items-center gap-2">
                        {savedRates.map((rate) => <button key={rate.id} type="button" onClick={() => setTaxRate(String(rate.percent))} className="text-[var(--color-link-action)] hover:underline">{rate.name} ({rate.percent}%)</button>)}
                        Sales tax %
                      </span>
                      <span className="flex items-center gap-3"><span className="w-20"><NumberField aria-label="Sales tax percent" placeholder="0" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} /></span>{money(totals.tax)}</span>
                    </div>
                  ) : null}
                  {exempt ? <p className="py-1 text-sm text-[var(--color-text-primary)]">This customer is tax exempt.</p> : null}
                  <div className="mt-6 flex justify-between py-2 font-semibold"><span>Invoice total</span><span>{money(totals.total)}</span></div>
                  {depositOn ? (
                    <>
                      <div className="flex items-center justify-between gap-3 py-2"><span>Deposit</span><span className="flex items-center gap-3"><AdjustmentInput label="Deposit" adj={deposit} onChange={setDeposit} />{money(depositDue)}</span></div>
                      <div className="flex justify-between py-2 font-semibold"><span>Balance due after deposit</span><span>{money(totals.total - depositDue)}</span></div>
                    </>
                  ) : <button type="button" onClick={() => setDepositOn(true)} className="block w-full py-2 text-right text-[var(--color-link-action)] hover:underline">+ Charge a deposit</button>}
                  {lateOn && Number(lateFee.value) > 0 ? <p className="py-1 text-sm text-[var(--color-text-primary)]">Late fee: {adjText(lateFee)} after the due date.</p> : null}
                  <button type="button" onClick={() => setShowTax((v) => !v)} className="mt-4 block w-full py-2 text-right text-[var(--color-link-action)] hover:underline">Edit totals</button>
                </div>
              </div>
              {error ? <p role="alert" className="mt-6 text-base text-[var(--color-negative)]">{error}</p> : null}
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div className="p-8">
            <div className="mx-auto max-w-[1380px] rounded bg-[var(--color-container-background-primary)] p-10 shadow">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-[var(--color-text-global)]">{company}</span>
                <span className="text-lg text-[var(--color-text-primary)]">Sign in</span>
              </div>
              <div className="mt-8 flex flex-wrap gap-6">
                <div className="min-w-[340px] flex-1 rounded-xl border border-[var(--color-divider-tertiary)] p-10 text-center">
                  <p className="text-sm uppercase tracking-wide text-[var(--color-text-primary)]">Balance due</p>
                  <p className="mt-3 text-5xl font-semibold text-[var(--color-text-global)]">{money(balanceDue)}</p>
                  {paymentsReady ? <Button variant="primary" className="mt-6" disabled>Pay now</Button> : null}
                </div>
                <div className="min-w-[340px] flex-1 space-y-4">
                  <div className="rounded-xl border border-[var(--color-divider-tertiary)] p-6">
                    <p className="text-xl font-semibold text-[var(--color-text-global)]">{customer?.name ?? "Customer"}</p>
                    <dl className="mt-3 space-y-1.5 text-base text-[var(--color-text-global)]">
                      <div className="flex justify-between"><dt>Invoice</dt><dd>{number}</dd></div>
                      <div className="flex justify-between"><dt>Due date</dt><dd>{dueDate}</dd></div>
                      <div className="flex justify-between"><dt>Invoice amount</dt><dd>{money(totals.total)}</dd></div>
                      {depositDue > 0 ? <div className="flex justify-between"><dt>Deposit due now</dt><dd>{money(depositDue)}</dd></div> : null}
                      {lateOn && Number(lateFee.value) > 0 ? <div className="flex justify-between"><dt>Late fee after due date</dt><dd>{adjText(lateFee)}</dd></div> : null}
                    </dl>
                    <button type="button" onClick={() => setTab("edit")} className="mt-4 rounded border border-[var(--color-button-border)] px-4 py-1.5 text-sm">View invoice</button>
                  </div>
                  <div className="rounded-xl border border-[var(--color-divider-tertiary)] p-6">
                    <p className="text-xl font-semibold text-[var(--color-text-global)]">Business details</p>
                    <p className="mt-2 text-base text-[var(--color-text-global)]">{company}</p>
                  </div>
                  <p className="text-sm text-[var(--color-text-primary)]">Information is protected and kept confidential.</p>
                </div>
              </div>
              {template === "modern" ? <p className="mt-6 text-sm text-[var(--color-text-primary)]">Modern template</p> : null}
            </div>
          </div>

        </div>
      )}
      </div>
      {sidePanel}
      </div>
      <Modal open={showDefaults} onClose={() => setShowDefaults(false)} title="Default settings for new invoices" size="md" onTop>
        <DefaultsForm
          initial={defaults}
          onCancel={() => setShowDefaults(false)}
          onSave={(next) => { setDefaults(next); setShowDefaults(false); toast({ variant: "success", title: "Default settings saved", description: "New invoices start with them." }); }}
        />
      </Modal>
    </FullScreenFormShell>
  );
}

function DefaultsForm({ initial, onCancel, onSave }: { initial: InvoiceDefaults; onCancel: () => void; onSave: (next: InvoiceDefaults) => void }) {
  const [terms, setTerms] = useState(initial.terms ?? "");
  const [instructions, setInstructions] = useState(initial.paymentInstructions ?? "");
  const [memo, setMemo] = useState(initial.memo ?? "");
  return (
    <div className="space-y-4">
      <Select label="Default terms" value={terms} onChange={setTerms} options={BILL_TERMS.map((t) => ({ value: t.value, label: t.label }))} placeholder="Use Net 30" allowCustomValue={false} />
      <Textarea label="Default payment instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={3} />
      <Textarea label="Default note to customer" value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" onClick={() => onSave({ ...(terms ? { terms } : {}), ...(instructions.trim() ? { paymentInstructions: instructions.trim() } : {}), ...(memo.trim() ? { memo: memo.trim() } : {}) })}>Save</Button>
      </div>
    </div>
  );
}
