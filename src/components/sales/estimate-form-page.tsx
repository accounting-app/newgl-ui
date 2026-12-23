"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, ClipboardPaste, Copy, GripVertical, Lock, LockOpen, Settings, SquarePen, Trash2, X } from "lucide-react";
import { AttachmentsField } from "@/components/accounting/attachments-field";
import { FullScreenFormShell, RT_TOOLBAR_LINK, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { externalServices, OFF_REASON } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { Accordion, AdjustmentInput, CELL, LABEL, NO_ADJ, PILL, RT_LINK, RT_PILL, ToggleRow, adjFromSaved, adjToSaved, money, type Adj } from "@/components/sales/invoice-form-page";
import { BrandLogos } from "@/components/sales/brand-logos";
import { useSalesData } from "@/components/sales/use-sales-data";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast/toast-context";
import { COPY_TO_KEYS, blankLine, draftTotals, takeCopiedDocument, toDocumentLines, toDraftLines, withQtyRate, type DraftLine } from "@/lib/accounting/document-lines";
import type { SalesTaxRate } from "@/lib/accounting/sales-tax";
import { useCompany } from "@/lib/company/company-provider";
import { useFormAttachments } from "@/lib/hooks/use-form-attachments";
import { useCompanyData } from "@/lib/local-store/use-company-data";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { printHtml } from "@/lib/print/transaction-print";
import { createInvoice } from "@/lib/services/invoices-service";
import type { Estimate, EstimateDetails, EstimateStatus } from "@/lib/services/estimates-service";
import { getPaymentStatus, type PaymentStatus } from "@/lib/services/payments-service";
import { localTodayIso } from "@/shared/utils/date";

type ShowKey = "shipTo" | "serviceDate" | "productService" | "sku";
const DEFAULT_SHOW: Record<ShowKey, boolean> = { shipTo: false, serviceDate: false, productService: true, sku: false };
const STATUS_OPTIONS: { value: EstimateStatus; label: string }[] = [
  { value: "OPEN", label: "Pending" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "DECLINED", label: "Rejected" },
  { value: "CLOSED", label: "Closed" }
];
type EstimateDefaults = { paymentInstructions?: string; memo?: string };
const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * QuickBooks' full-screen estimate (/estimate): an Edit tab with the customer, dates, accepted by/date, lines, notes,
 * deposit request and attachments, and a Payor view tab with what the customer sees. The Manage panel holds the status,
 * the look of the form, discount/shipping and Print later / Send later. Accepting online and e-signatures need an outside
 * service, so they are left out. RightTool's extras (Export CSV, Paste Excel, Payee Details, Clear 0 Value Lines) stay.
 */
export function EstimateFormPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const { customers, productsServices, estimates, loading, addCustomer, addEstimate, updateEstimate } = useSalesData();
  const attachments = useFormAttachments();
  const company = activeCompany?.label || activeCompany?.name || "";
  const txnId = params.get("txnId");
  const key = (name: string) => (activeCompany ? companyScopedKey(activeCompany.name, name) : `newgl:phase1:pending:${name}`);

  const [tab, setTab] = useState<"edit" | "payor">("edit");
  const [banner, setBanner] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [customerId, setCustomerId] = useState(params.get("customer") ?? "");
  const [number, setNumber] = useState("");
  const [estimateDate, setEstimateDate] = useState(() => localTodayIso());
  const [expirationDate, setExpirationDate] = useState("");
  const [acceptedBy, setAcceptedBy] = useState("");
  const [acceptedDate, setAcceptedDate] = useState("");
  const [status, setStatus] = useState<EstimateStatus>("OPEN");
  const [lines, setLines] = useState<DraftLine[]>([blankLine(1)]);
  const [taxRate, setTaxRate] = useState("");
  const [showTax, setShowTax] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [memo, setMemo] = useState("");
  const [statementMemo, setStatementMemo] = useState("");
  const [shipTo, setShipTo] = useState("");
  const [delivery, setDelivery] = useState<NonNullable<EstimateDetails["delivery"]>>("NONE");
  const [template, setTemplate] = useState<NonNullable<EstimateDetails["template"]>>("standard");
  const [discountOn, setDiscountOn] = useState(false);
  const [discount, setDiscount] = useState<Adj>(NO_ADJ);
  const [shippingOn, setShippingOn] = useState(false);
  const [shipping, setShipping] = useState("");
  const [deposit, setDeposit] = useState<Adj>(NO_ADJ);
  const [progressOn, setProgressOn] = useState(false);
  const [showDefaults, setShowDefaults] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [payStatus, setPayStatus] = useState<PaymentStatus | null>(null);
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  const loadedFor = useRef<string | null>(null);
  const numberTyped = useRef(false);
  const defaultsApplied = useRef(false);

  const [custom, setCustom] = usePersistedJSON<Record<ShowKey, boolean>>(key("estimate-customization"), DEFAULT_SHOW);
  const [defaultTemplate, setDefaultTemplate] = usePersistedJSON<"standard" | "modern">(key("estimate-default-template"), "standard");
  const [defaults, setDefaults] = usePersistedJSON<EstimateDefaults>(key("estimate-defaults"), {});
  const [savedRates] = useCompanyData<SalesTaxRate[]>(key("sales-tax-rates"), []);
  const show = { ...DEFAULT_SHOW, ...custom };

  useEffect(() => {
    void getPaymentStatus().then(setPayStatus).catch(() => setPayStatus(null));
  }, []);

  const editing: Estimate | undefined = txnId ? estimates.find((e) => e.id === txnId) : undefined;
  useEffect(() => {
    if (!txnId || !editing || loadedFor.current === txnId) return;
    loadedFor.current = txnId;
    setCustomerId(editing.customerId);
    setNumber(editing.estimateNumber ?? "");
    numberTyped.current = true;
    setEstimateDate(editing.estimateDate);
    setExpirationDate(editing.expirationDate ?? "");
    setStatus(editing.status);
    setLines(toDraftLines(editing));
    setTaxRate(editing.taxRate ? String(editing.taxRate) : "");
    setMemo(editing.memo ?? "");
    const d = editing.details;
    setInstructions(d?.paymentInstructions ?? "");
    setStatementMemo(d?.statementMemo ?? "");
    setShipTo(d?.shipTo ?? "");
    setAcceptedBy(d?.acceptedBy ?? "");
    setAcceptedDate(d?.acceptedDate ?? "");
    setDelivery(d?.delivery ?? "NONE");
    setTemplate(d?.template ?? "standard");
    setDiscountOn(Boolean(d?.discount));
    setDiscount(adjFromSaved(d?.discount));
    setShippingOn(Boolean(d?.shippingFee));
    setShipping(d?.shippingFee ? String(d.shippingFee) : "");
    setDeposit(adjFromSaved(d?.deposit));
    void attachments.loadLinked(editing.id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txnId, editing]);
  // "Copy to Estimate" from another form leaves its lines and memo behind (?copy=1); take them once.
  useEffect(() => {
    if (params.get("copy") !== "1") return;
    const draft = takeCopiedDocument(COPY_TO_KEYS.estimate);
    if (!draft) return;
    setLines(toDraftLines({ lines: draft.lines, amount: draft.amount }));
    setMemo(draft.memo);
    if (draft.customer) setCustomerId(draft.customer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!txnId) setTemplate(defaultTemplate);
  }, [txnId, defaultTemplate]);
  useEffect(() => {
    if (txnId || defaultsApplied.current) return;
    defaultsApplied.current = true;
    if (defaults.paymentInstructions) setInstructions(defaults.paymentInstructions);
    if (defaults.memo) setMemo((current) => current || defaults.memo!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txnId]);
  const nextNumber = useMemo(() => {
    const numeric = estimates.map((e) => Number(e.estimateNumber)).filter((n) => Number.isInteger(n) && n > 0);
    return String(numeric.length ? Math.max(...numeric) + 1 : 1001);
  }, [estimates]);
  useEffect(() => {
    if (!txnId && !numberTyped.current && !loading) setNumber(nextNumber);
  }, [txnId, loading, nextNumber]);

  const customer = customers.find((c) => c.id === customerId);
  const exempt = Boolean(customer?.taxExempt);
  const totals = draftTotals(lines, exempt ? "" : taxRate, {
    discount: discountOn ? (adjToSaved(discount) ?? undefined) : undefined,
    shippingFee: shippingOn && Number(shipping) > 0 ? Number(shipping) : undefined
  });
  const depositDue = Number(deposit.value) > 0 ? Math.min(totals.total, deposit.type === "PERCENT" ? Math.round(totals.total * Number(deposit.value)) / 100 : Number(deposit.value)) : 0;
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
  const clearZero = () => setLines((current) => {
    const kept = current.filter((l) => Number(l.amount) > 0 || l.productServiceId || l.description);
    return kept.length ? kept : [blankLine(1)];
  });

  function exportCsv() {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const name = (id: string) => productsServices.find((p) => p.id === id)?.name ?? "";
    const rows = [["Product/Service", "Description", "Qty", "Rate", "Amount"], ...lines.filter((l) => l.productServiceId || l.description || l.amount).map((l) => [name(l.productServiceId), l.description, l.qty, l.rate, l.amount])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(escape).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "estimate-lines.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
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

  /** Saves the estimate (new or edited). Returns it, or null when something needs fixing first. */
  async function persist(): Promise<Estimate | null> {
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
      const details: EstimateDetails = {
        paymentInstructions: instructions.trim(),
        statementMemo: statementMemo.trim(),
        shipTo: shipTo.trim(),
        acceptedBy: acceptedBy.trim(),
        acceptedDate,
        delivery,
        template,
        ...(discountOn && adjToSaved(discount) ? { discount: adjToSaved(discount) } : {}),
        ...(shippingOn && Number(shipping) > 0 ? { shippingFee: Number(shipping) } : {}),
        ...(adjToSaved(deposit) ? { deposit: adjToSaved(deposit) } : {})
      };
      const input = { customerId: id, estimateNumber: number.trim() || undefined, estimateDate, expirationDate: expirationDate || undefined, lines: saved, taxRate: !exempt && Number(taxRate) > 0 ? Number(taxRate) : 0, memo: memo.trim() || undefined, details };
      const estimate = editing ? await updateEstimate(editing.id, { ...input, status }) : await addEstimate(input);
      if (!editing && status !== "OPEN") await updateEstimate(estimate.id, { status });
      await attachments.linkTo(estimate.id).catch(() => toast({ variant: "error", title: "Saved, but the attachments could not be linked" }));
      return estimate;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save this estimate.";
      setError(message);
      // The message above sits at the bottom of a long form; a toast is seen wherever you are.
      toast({ variant: "error", title: "Could not save this estimate", description: message });
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function save(after: "stay" | "close" | "new") {
    const estimate = await persist();
    if (!estimate) return;
    toast({ variant: "success", title: "Estimate saved" });
    if (after === "close") return leaveFormPage(router);
    if (after === "new") return window.location.assign("/estimate");
    if (!txnId) router.replace(`/estimate?txnId=${estimate.id}`);
  }

  function documentHtml(estimate: Estimate) {
    const name = (id?: string) => productsServices.find((p) => p.id === id)?.name ?? "";
    const rows = (estimate.lines ?? []).map((l) => `<tr><td>${escapeHtml(name(l.productServiceId))}</td><td>${escapeHtml(l.description ?? "")}</td><td style="text-align:right">${l.qty ?? ""}</td><td style="text-align:right">${l.rate != null ? money(l.rate) : ""}</td><td style="text-align:right">${money(l.amount)}</td></tr>`).join("");
    const d = estimate.details;
    return `<html><head><title>Estimate ${escapeHtml(estimate.estimateNumber ?? "")}</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#222}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}th{background:#f3f4f6}</style></head><body>
<h1>${escapeHtml(company)}</h1><h2>Estimate ${escapeHtml(estimate.estimateNumber ?? "")}</h2>
<p><b>${escapeHtml(customer?.name ?? "")}</b><br/>Date: ${estimate.estimateDate}${estimate.expirationDate ? `<br/>Expires: ${estimate.expirationDate}` : ""}</p>
<table><thead><tr><th>Product/service</th><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
<p style="text-align:right"><b>Estimate total: ${money(estimate.amount)}</b></p>
${d?.deposit ? `<p style="text-align:right">Deposit request: ${d.deposit.type === "PERCENT" ? `${d.deposit.value}%` : money(d.deposit.value)}</p>` : ""}
${estimate.memo ? `<p>${escapeHtml(estimate.memo)}</p>` : ""}${d?.paymentInstructions ? `<p>${escapeHtml(d.paymentInstructions)}</p>` : ""}</body></html>`;
  }
  async function printOrDownload() {
    const estimate = await persist();
    if (!estimate) return;
    printHtml(documentHtml(estimate));
    if (!txnId) router.replace(`/estimate?txnId=${estimate.id}`);
  }
  async function reviewAndSend() {
    const estimate = await persist();
    if (!estimate) return;
    setEmailRequest({
      kind: "ESTIMATE",
      relatedId: estimate.id,
      to: customer?.email ?? "",
      subject: `Estimate ${estimate.estimateNumber ?? ""} from ${company}`.replace("  ", " "),
      message: `Hi ${customer?.name ?? ""},\n\nHere's your estimate ${estimate.estimateNumber ?? ""} for ${money(estimate.amount)}.\n\nThank you for your business.`,
      summary: `Estimate ${estimate.estimateNumber ?? ""}, ${money(estimate.amount)}`,
      html: documentHtml(estimate)
    });
    if (!txnId) router.replace(`/estimate?txnId=${estimate.id}`);
  }
  /** Turns the saved estimate into an invoice for the same customer and lines, and marks the estimate accepted. */
  async function createInvoiceFromEstimate() {
    const estimate = await persist();
    if (!estimate) return;
    try {
      const today = localTodayIso();
      const due = new Date(`${today}T00:00:00`);
      due.setDate(due.getDate() + 30);
      const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`;
      const invoice = await createInvoice({ customerId: estimate.customerId, lines: estimate.lines, taxRate: estimate.taxRate, invoiceDate: today, dueDate: dueIso, amount: estimate.amount, memo: estimate.memo });
      if (estimate.status === "OPEN") await updateEstimate(estimate.id, { status: "ACCEPTED" });
      toast({ variant: "success", title: `Invoice ${invoice.invoiceNumber ?? ""} created from this estimate`.replace("  ", " ") });
      router.push(`/invoice?txnId=${invoice.id}`);
    } catch (err) {
      toast({ variant: "error", title: "Could not create an invoice", description: err instanceof Error ? err.message : undefined });
    }
  }

  const customerEstimates = estimates.filter((e) => e.customerId === customerId).sort((a, b) => b.estimateDate.localeCompare(a.estimateDate)).slice(0, 5);
  const [lookup, setLookup] = useState(false);
  const paymentsReady = Boolean(payStatus?.connected && payStatus.chargesEnabled);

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
            <Button variant="primary" title="Edit the email you'll send with the estimate attached, add recipients, and review what the email will look like." className="!rounded-r-none" disabled={saving} onClick={() => void reviewAndSend()}>Review and send</Button>
            <DropdownMenu
              align="right"
              items={[
                { label: "Send and close", onSelect: () => void reviewAndSend() },
                { label: "Print and close", onSelect: () => void printOrDownload() },
                { label: "Create invoice", onSelect: () => void createInvoiceFromEstimate() }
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
                { label: "Create invoice", onSelect: () => void createInvoiceFromEstimate() },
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

  const sidePanel = (
    <div inert={!panelOpen} aria-hidden={!panelOpen} className={`shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out ${panelOpen ? "w-[500px]" : "w-0"}`}>
      <aside className="h-full w-[500px] space-y-8 border-l border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-6">
        <div className="flex items-start justify-between">
          <div><h2 className="text-2xl text-[var(--color-text-global)]">Estimate {number}</h2><button type="button" onClick={() => setShowDefaults(true)} className="mt-2 block text-base text-[var(--color-link-action)] hover:underline">Edit default settings</button></div>
          <button type="button" aria-label="Close panel" onClick={() => setPanelOpen(false)}><X className="h-6 w-6" aria-hidden="true" /></button>
        </div>
        <select aria-label="Estimate status" value={status} onChange={(e) => setStatus(e.target.value as EstimateStatus)} className="h-9 rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-sm text-[var(--color-text-global)]">
          {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Accordion title="Customization">
          <ToggleRow label="Ship to" checked={show.shipTo} onChange={(v) => setCustom({ ...show, shipTo: v })} />
          <ToggleRow label="Service date" hint checked={show.serviceDate} onChange={(v) => setCustom({ ...show, serviceDate: v })} />
          <ToggleRow label="Product/service" hint checked={show.productService} onChange={(v) => setCustom({ ...show, productService: v })} />
          <ToggleRow label="SKU" hint checked={show.sku} onChange={(v) => setCustom({ ...show, sku: v })} />
        </Accordion>
        <Accordion title="Payment options">
          <ToggleRow label="Discount" checked={discountOn} onChange={(v) => { setDiscountOn(v); if (!v) setDiscount(NO_ADJ); }} />
          <ToggleRow label="Shipping fee" checked={shippingOn} onChange={(v) => { setShippingOn(v); if (!v) setShipping(""); }} />
          <p className="mt-2 text-base text-[var(--color-text-global)]">Accept cards, bank transfers, and more once your customer approves.</p>
          <div className="my-4"><BrandLogos small /></div>
          <Button variant="secondary" className="w-full" disabled={!externalServices.payments} title={externalServices.payments ? undefined : OFF_REASON.payments} onClick={() => router.push("/paymentsactivation?p_prioritycode=getpaidonline")}>{paymentsReady ? "Manage" : "Get started"}</Button>
        </Accordion>
        <Accordion title="Design">
          <div className="flex items-center justify-between"><b className="text-lg text-[var(--color-text-global)]">Modernized template</b><button type="button" onClick={() => { setDefaultTemplate("modern"); toast({ variant: "success", title: "Modern is now the default" }); }} className="text-base text-[var(--color-link-action)] hover:underline">Make default</button></div>
          <label className="my-4 flex items-center gap-3 text-lg text-[var(--color-text-global)]"><input type="radio" name="tpl" checked={template === "modern"} onChange={() => setTemplate("modern")} className="h-5 w-5 accent-[#2d6b5a]" />Modern</label>
          <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] pt-4"><b className="text-lg text-[var(--color-text-global)]">Other templates</b><button type="button" onClick={() => { setDefaultTemplate("standard"); toast({ variant: "success", title: "Standard is now the default" }); }} className="text-base text-[var(--color-link-action)] hover:underline">Make default</button></div>
          <label className="mt-4 flex items-center gap-3 text-lg text-[var(--color-text-global)]"><input type="radio" name="tpl" checked={template === "standard"} onChange={() => setTemplate("standard")} className="h-5 w-5 accent-[#2d6b5a]" />Standard</label>
        </Accordion>
        <Accordion title="Progress invoicing">
          <ToggleRow label="Send multiple, partial invoices against this estimate." checked={progressOn} onChange={setProgressOn} />
          {progressOn ? (
            <div className="mt-2 space-y-3 text-base text-[var(--color-text-global)]">
              <p>Save the estimate, then on a new invoice open Progress invoicing and pick this estimate to bill a share of it.</p>
              <Button variant="secondary" className="w-full" onClick={() => window.open("/invoice", "_blank")}>Open a new invoice</Button>
            </div>
          ) : null}
        </Accordion>
        <Accordion title="Scheduling">
          <p className="text-lg font-semibold text-[var(--color-text-global)]">More options</p>
          <ToggleRow label="Print later" checked={delivery === "PRINT_LATER"} onChange={(v) => setDelivery(v ? "PRINT_LATER" : "NONE")} />
          <ToggleRow label="Send later" checked={delivery === "SEND_LATER"} onChange={(v) => setDelivery(v ? "SEND_LATER" : "NONE")} />
        </Accordion>
      </aside>
    </div>
  );

  return (
    <FullScreenFormShell title={`Estimate ${number}`} onClose={() => leaveFormPage(router)} toolbar={toolbar} hideSettings footer={footer}>
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      <div className="flex items-center justify-between border-b border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-6">
        <div className="flex gap-2">
          {(["edit", "payor"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`border-b-4 px-4 py-4 text-lg ${tab === id ? "border-[#2d6b5a] text-[var(--color-text-global)]" : "border-transparent text-[var(--color-text-primary)]"}`}>
              {id === "edit" ? "Edit" : "Payor view"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-6 text-lg text-[var(--color-text-global)]">
          <button type="button" title="Open the panel to change the status, the look and feel, or organize what shows up on your estimate." aria-pressed={panelOpen} onClick={() => setPanelOpen((v) => !v)} className="flex items-center gap-2 rounded px-2 py-1 hover:underline"><Settings className="h-5 w-5" aria-hidden="true" />Manage</button>
          <FeedbackButton className="flex items-center gap-2 hover:underline">Feedback</FeedbackButton>
        </div>
      </div>

      <div className="flex min-h-full">
        <div className="min-w-0 flex-1">
          {tab === "edit" ? (
            <div className="px-6 pb-10 pt-6">
              {banner ? (
                <div className="mb-8 flex items-center justify-between rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-5 py-4 text-base text-[var(--color-text-global)]">
                  <span className="flex items-start gap-3"><span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2f6fd0] text-[13px] font-bold leading-none text-white">i</span><span>We made changes to how Estimates look onscreen so you can focus on entering data. There&apos;s no change to your PDF and email. To preview them, select <b>Print or download</b> or <b>Review and send</b>.</span></span>
                  <button type="button" aria-label="Dismiss" onClick={() => setBanner(false)}><X className="h-5 w-5" aria-hidden="true" /></button>
                </div>
              ) : null}

              <div className="rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]">
                <div className="flex justify-end px-8 pb-6 pt-12">
                  <p className="text-base text-[var(--color-text-global)]">Amount (hidden): <b>{money(totals.total)}</b></p>
                </div>

                <div className="flex flex-wrap gap-10 bg-[var(--color-container-background-accent)] px-8 pb-12 pt-8">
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
                    {show.shipTo ? <div className="mt-4"><Textarea label="Ship to" value={shipTo} onChange={(e) => setShipTo(e.target.value)} rows={3} /></div> : null}
                  </div>

                  <div className="relative w-[200px] self-start">
                    <button type="button" disabled={!customer} onClick={() => customer && window.open(`/customerdetail?nameId=${encodeURIComponent(customer.id)}`, "_blank")} className={RT_LINK}>Payee Details</button>
                    <button type="button" onClick={() => setLookup((v) => !v)} className={`${RT_LINK} underline`}>Last Estimates for this Customer</button>
                    {lookup ? (
                      <div className="my-2 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow">
                        <div className="flex justify-between"><b className="text-[var(--color-text-global)]">Last Estimates</b><button type="button" aria-label="Close" onClick={() => setLookup(false)}><X className="h-4 w-4" aria-hidden="true" /></button></div>
                        {!customerId ? <p className="mt-1 text-[var(--color-text-primary)]">Select a customer first.</p> : customerEstimates.length === 0 ? <p className="mt-1 text-[var(--color-text-primary)]">No estimates for this customer yet.</p> : customerEstimates.map((e) => (
                          <a key={e.id} href={`/estimate?txnId=${e.id}`} target="_blank" rel="noreferrer" className="mt-1 flex justify-between text-sm text-[var(--color-link-action)] hover:underline"><span>#{e.estimateNumber} · {e.estimateDate}</span><span>{money(e.amount)}</span></a>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="grid w-[680px] max-w-full grid-cols-2 gap-x-6 gap-y-3">
                    <div>
                      <label className={LABEL} htmlFor="est-no">Estimate no.</label>
                      <InputField id="est-no" value={number} onChange={(e) => { numberTyped.current = true; setNumber(e.target.value); }} />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="est-by">Accepted by</label>
                      <InputField id="est-by" value={acceptedBy} onChange={(e) => setAcceptedBy(e.target.value)} />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="est-date">Estimate date</label>
                      <DateField id="est-date" value={estimateDate} onChange={setEstimateDate} />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="est-acc">Accepted date</label>
                      <DateField id="est-acc" value={acceptedDate} onChange={setAcceptedDate} />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="est-exp">Expiration date</label>
                      <DateField id="est-exp" value={expirationDate} onChange={setExpirationDate} />
                    </div>
                  </div>
                </div>

                <div className="px-8 pb-8 pt-10">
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
                        {lines.map((line, index) => {
                          const cellInput = "[&_input]:!border-transparent [&_input]:!bg-transparent [&_input]:!shadow-none hover:[&_input]:!border-[var(--color-input-border-primary)] focus-within:[&_input]:!border-[var(--override-focus)]";
                          return (
                            <tr key={line.id} className="border-b border-dashed border-[var(--color-divider-tertiary)] align-middle">
                              <td className="border-x border-dashed border-[var(--color-divider-tertiary)] py-2 text-center text-[var(--color-icon-secondary)]"><GripVertical className="h-5 w-5" aria-hidden="true" /></td>
                              <td className="border-r border-dashed border-[var(--color-divider-tertiary)] py-2 pl-2 text-[var(--color-text-primary)]">{index + 1}</td>
                              {show.productService ? <td className={`${cellInput} min-w-[220px] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2`}><Select label="" value={line.productServiceId} onChange={(v) => pickItem(line, v)} options={options} placeholder="" allowCustomValue={false} menuInPortal /></td> : null}
                              {show.sku ? <td className="border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2 text-[var(--color-text-primary)]">{productsServices.find((p) => p.id === line.productServiceId)?.sku ?? ""}</td> : null}
                              {show.serviceDate ? <td className={`${cellInput} w-44 border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2`}><DateField value={line.serviceDate ?? ""} onChange={(v) => updateLine(line.id, { serviceDate: v })} /></td> : null}
                              <td className={`${cellInput} min-w-[240px] border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2`}><input aria-label={`Line ${index + 1} description`} className={CELL} value={line.description} onChange={(e) => updateLine(line.id, { description: e.target.value })} /></td>
                              <td className={`${cellInput} border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2`}><NumberField aria-label={`Line ${index + 1} quantity`} value={line.qty} onChange={(e) => updateLine(line.id, { qty: e.target.value })} /></td>
                              <td className={`${cellInput} border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2`}><NumberField aria-label={`Line ${index + 1} rate`} currency value={line.rate} onChange={(e) => updateLine(line.id, { rate: e.target.value })} /></td>
                              <td className={`${cellInput} border-r border-dashed border-[var(--color-divider-tertiary)] px-2 py-2`}><NumberField aria-label={`Line ${index + 1} amount`} currency value={line.amount} onChange={(e) => updateLine(line.id, { amount: e.target.value })} /></td>
                              {taxVisible ? <td className="border-r border-dashed border-[var(--color-divider-tertiary)] py-2 text-center"><input type="checkbox" aria-label={`Line ${index + 1} taxable`} checked={line.taxable} onChange={(e) => { updateLine(line.id, { taxable: e.target.checked }); if (e.target.checked) setShowTax(true); }} /></td> : null}
                              <td className="py-2"><button type="button" aria-label={lockedLines.has(line.id) ? `Unlock line ${index + 1}` : `Lock line ${index + 1}`} title="Lock: keep the description, qty and rate when the item changes" onClick={() => toggleLock(line.id)} className="mr-2 text-[var(--color-icon-secondary)]">{lockedLines.has(line.id) ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}</button><button type="button" aria-label={`Copy line ${index + 1}`} title="Copy this row" onClick={() => copyRow(line)} className="mr-2 text-[var(--color-icon-secondary)]"><Copy className="h-4 w-4" aria-hidden="true" /></button><button type="button" aria-label={`Delete line ${index + 1}`} onClick={() => setLines((c) => (c.length > 1 ? c.filter((l) => l.id !== line.id) : [blankLine(1)]))} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button></td>
                            </tr>
                          );
                        })}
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
                      <button type="button" onClick={clearZero} className={`${RT_PILL} ml-4`}>Clear 0 Value Lines</button>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap justify-between gap-10">
                    <div className="w-[548px] max-w-full space-y-6">
                      <div>
                        <p className="mb-1 flex items-center gap-3 text-base text-[var(--color-text-global)]"><span className="font-semibold">Online payments</span>{paymentsReady ? <span className="text-[var(--color-positive)]">On</span> : <button type="button" onClick={() => router.push("/paymentsactivation?p_prioritycode=getpaidonline")} className="font-semibold text-[var(--color-link-action)] hover:underline">Get started</button>}</p>
                        <BrandLogos />
                      </div>
                      <div>
                        <label className="mb-1 block text-base text-[var(--color-text-global)]">Payment instructions</label>
                        <Textarea aria-label="Payment instructions" placeholder="Tell your customer how you want to get paid." value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4} />
                      </div>
                      <div>
                        <label className="mb-1 block text-base font-semibold text-[var(--color-text-global)]">Note to customer</label>
                        <Textarea aria-label="Note to customer" placeholder="Thank you for your business." value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
                      </div>
                      <div>
                        <label className="mb-1 block text-base font-semibold text-[var(--color-text-global)]">Memo on statement (hidden)</label>
                        <Textarea aria-label="Memo on statement (hidden)" placeholder="This memo will not show up on your estimate, but will appear on the statement." value={statementMemo} onChange={(e) => setStatementMemo(e.target.value)} rows={3} />
                      </div>
                      <AttachmentsField attachments={attachments} formLabel="estimate" />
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
                      <div className="mt-6 flex justify-between py-2 font-semibold"><span>Estimate total</span><span>{money(totals.total)}</span></div>
                      <div className="flex items-center justify-between gap-3 py-2"><span className="underline decoration-dotted underline-offset-4" title="Ask your customer for part of the total when they accept. It doesn't change the estimate total.">Deposit request</span><span className="flex items-center gap-3"><AdjustmentInput label="Deposit request" adj={deposit} onChange={setDeposit} />{money(depositDue)}</span></div>
                      <button type="button" onClick={() => setShowTax((v) => !v)} className="mt-4 block w-full py-2 text-right text-[var(--color-link-action)] hover:underline">Edit totals</button>
                    </div>
                  </div>
                  {error ? <p role="alert" className="mt-6 text-base text-[var(--color-negative)]">{error}</p> : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8">
              <div className="mx-auto max-w-[1380px] rounded bg-[var(--color-container-background-primary)] p-10 shadow">
                <span className="text-2xl font-bold text-[var(--color-text-global)]">{company}</span>
                <div className="mt-8 flex flex-wrap gap-6">
                  <div className="min-w-[340px] flex-1 rounded-xl border border-[var(--color-divider-tertiary)] p-10 text-center">
                    <p className="text-sm uppercase tracking-wide text-[var(--color-text-primary)]">Estimate total</p>
                    <p className="mt-3 text-5xl font-semibold text-[var(--color-text-global)]">{money(totals.total)}</p>
                    {depositDue > 0 ? <p className="mt-3 text-base text-[var(--color-text-global)]">Deposit requested: {money(depositDue)}</p> : null}
                  </div>
                  <div className="min-w-[340px] flex-1 space-y-4">
                    <div className="rounded-xl border border-[var(--color-divider-tertiary)] p-6">
                      <p className="text-xl font-semibold text-[var(--color-text-global)]">{customer?.name ?? "Customer"}</p>
                      <dl className="mt-3 space-y-1.5 text-base text-[var(--color-text-global)]">
                        <div className="flex justify-between"><dt>Estimate</dt><dd>{number}</dd></div>
                        <div className="flex justify-between"><dt>Estimate date</dt><dd>{estimateDate}</dd></div>
                        {expirationDate ? <div className="flex justify-between"><dt>Expires</dt><dd>{expirationDate}</dd></div> : null}
                      </dl>
                      <button type="button" onClick={() => setTab("edit")} className="mt-4 rounded border border-[var(--color-button-border)] px-4 py-1.5 text-sm">View estimate</button>
                    </div>
                    <p className="text-sm text-[var(--color-text-primary)]">Accepting an estimate online needs an outside service, so for now set the status yourself in Manage.</p>
                  </div>
                </div>
                {template === "modern" ? <p className="mt-6 text-sm text-[var(--color-text-primary)]">Modern template</p> : null}
              </div>
            </div>
          )}
        </div>
        {sidePanel}
      </div>
      <Modal open={showDefaults} onClose={() => setShowDefaults(false)} title="Default settings for new estimates" size="md" onTop>
        <DefaultsForm
          initial={defaults}
          onCancel={() => setShowDefaults(false)}
          onSave={(next) => { setDefaults(next); setShowDefaults(false); toast({ variant: "success", title: "Default settings saved", description: "New estimates start with them." }); }}
        />
      </Modal>
    </FullScreenFormShell>
  );
}

function DefaultsForm({ initial, onCancel, onSave }: { initial: EstimateDefaults; onCancel: () => void; onSave: (next: EstimateDefaults) => void }) {
  const [instructions, setInstructions] = useState(initial.paymentInstructions ?? "");
  const [memo, setMemo] = useState(initial.memo ?? "");
  return (
    <div className="space-y-4">
      <Textarea label="Payment instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={3} />
      <Textarea label="Note to customer" value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} />
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" onClick={() => onSave({ ...(instructions.trim() ? { paymentInstructions: instructions.trim() } : {}), ...(memo.trim() ? { memo: memo.trim() } : {}) })}>Save</Button>
      </div>
    </div>
  );
}
