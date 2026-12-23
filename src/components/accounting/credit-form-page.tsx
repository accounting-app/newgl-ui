"use client";

import { localTodayIso } from "@/shared/utils/date";
import { useEffect, useMemo, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import { FullScreenFormShell, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { InputField } from "@/components/ui/input-field";
import { RecurringIntervalRow, RecurringNameRow, useRecurringTemplate } from "@/components/accounting/recurring-template-fields";
import { externalServices, OFF_REASON } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { useCompany } from "@/lib/company/company-provider";
import { printHtml, transactionPrintHtml } from "@/lib/print/transaction-print";
import { advanceRecurring, createRecurring, listRecurring, updateRecurring } from "@/lib/services/recurring-service";
import { useProductsServices } from "@/lib/hooks/use-products-services";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { nextAccountCode } from "@/lib/accounting/next-account-code";
import { findPayableAccount, findReceivableAccount } from "@/lib/accounting/receivables";
import { creditPostings, type CreditKind } from "@/lib/accounting/credit-postings";
import { useCustomers } from "@/lib/hooks/use-customers";
import { cents } from "@/lib/hooks/use-payment-allocation";
import { formDetails, useSavedTransaction } from "@/lib/hooks/use-saved-transaction";
import { useVendors } from "@/lib/hooks/use-vendors";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";
import { updateDocument } from "@/lib/services/documents-service";
import { allocateCost } from "@/lib/accounting/adjustments";
import { ExpensePasteModal } from "@/components/accounting/expense-paste-modal";
import type { PastedLine } from "@/components/accounting/expense-paste-modal";

const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";
const OUTLINE_BUTTON = "rounded-md border-2 border-[var(--color-ui-primary)] px-4 py-1.5 font-medium text-[var(--color-ui-primary)] hover:bg-[var(--color-action-passive-subtle-hover)]";

type Line = { id: number; accountId: string; description: string; amount: string };
const blankLines = () => [1, 2, 3].map((id) => ({ id, accountId: "", description: "", amount: "" }));

const KINDS = {
  creditmemo: { title: "Credit Memo", type: "CREDIT_MEMO", contact: "customer", payeeLabel: "Customer", lineLabel: "Product, service or income account", doneLabel: "Credit memo saved" },
  vendorcredit: { title: "Vendor Credit", type: "VENDOR_CREDIT", contact: "vendor", payeeLabel: "Vendor", lineLabel: "Category", doneLabel: "Vendor credit saved" },
  cccredit: { title: "Credit Card Credit", type: "CREDIT_CARD_CREDIT", contact: "vendor", payeeLabel: "Payee", lineLabel: "Category", doneLabel: "Credit card credit saved" },
  paydown: { title: "Pay Down Credit Card", type: "TRANSFER", contact: "none", payeeLabel: "Payee", lineLabel: "", doneLabel: "Credit card payment saved" }
} as const satisfies Record<CreditKind, unknown>;

// RIGHTTOOL (no number) RightTool-style extra buttons on this form
const RT_BUTTON = "rounded-md border border-[var(--color-divider-secondary,var(--color-divider-tertiary))] px-3 py-1.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";
const LINK_BUTTON = "font-medium text-[var(--color-ui-primary)] hover:underline disabled:opacity-50";
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

// One form for the credits QBO has next to bills and invoices, and for paying down a card:
// - Credit memo: money owed back to a customer (income down, receivables down). Applied to invoices on Receive payment.
// - Vendor credit: money a vendor owes us (expenses down, payables down). Applied to bills on Bill payment.
// - Credit card credit: a refund onto a card (expenses down, card balance down).
// - Pay down credit card: money moved from a bank account to the card.
export function CreditFormPage({ kind }: { kind: CreditKind }) {
  const rules = KINDS[kind];
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const { items: vendors } = useVendors();
  const { items: customers } = useCustomers();
  const txnId = params.get("txnId");
  const { activeCompany } = useCompany();
  const tpl = useRecurringTemplate();
  const [useTplId, setUseTplId] = useState<string | null>(null); // template this form was filled from
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const { items: products } = useProductsServices();
  const [payee, setPayee] = useState(params.get("payee") ?? "");
  const [accountId, setAccountId] = useState("");
  const [bankId, setBankId] = useState("");
  const [date, setDate] = useState(() => localTodayIso());
  const [refNo, setRefNo] = useState("");
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState<Line[]>(blankLines);
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeLineId, setActiveLineId] = useState<number | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);

  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);

  const { loaded, loadError } = useSavedTransaction(txnId, rules.type, rules.title.toLowerCase(), (txn) => {
    setDate(txn.transactionDate);
    setPayee(txn.payee ?? "");
    setRefNo(txn.referenceNumber ?? "");
    setMemo(txn.memo ?? "");
    if (kind === "paydown") {
      const debit = txn.postings.find((p) => p.type === "DEBIT");
      const credit = txn.postings.find((p) => p.type === "CREDIT");
      if (!debit || !credit) return "This transfer can't be shown here.";
      setAccountId(debit.accountId);
      setBankId(credit.accountId);
      setAmount(debit.amount.toFixed(2));
      return;
    }
    const lineSide = kind === "creditmemo" ? "DEBIT" : "CREDIT";
    const rows = txn.postings.filter((p) => p.type === lineSide);
    if (rows.length === 0) return "This credit has lines this form can't show.";
    if (kind === "cccredit") setAccountId(txn.postings.find((p) => p.type === "DEBIT")?.accountId ?? "");
    setLines(rows.map((p, i) => ({ id: i + 1, accountId: p.accountId, description: p.description ?? "", amount: p.amount.toFixed(2) })));
  });

  // ?template=<id> fills the form from a saved template; &edit=1 changes the template, otherwise saving counts the occurrence as done.
  const templateParam = params.get("template");
  const editParam = params.get("edit") === "1";
  useEffect(() => {
    if (!templateParam) return;
    listRecurring()
      .then((all) => {
        const t = all.find((x) => x.id === templateParam);
        if (!t) return toast({ variant: "error", title: "That recurring template no longer exists" });
        const f = (t.formState ?? {}) as { payee?: string; accountId?: string; memo?: string; lines?: Line[] };
        setPayee(f.payee ?? t.payload.payee ?? "");
        setAccountId(f.accountId ?? "");
        setMemo(f.memo ?? "");
        if (f.lines?.length) setLines(f.lines.map((l, i) => ({ ...l, id: i + 1 })));
        if (editParam) tpl.load(t);
        else setUseTplId(t.id);
      })
      .catch(() => toast({ variant: "error", title: "Could not load the recurring template" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateParam]);

  // ?copy=1: start from what another form copied (used once). The payee is matched by name.
  const [copiedPayee, setCopiedPayee] = useState("");
  // The delayed credit this memo is being made from; saving closes it.
  const sourceDocument = useRef("");
  useEffect(() => {
    if (params.get("copy") !== "1") return;
    const key = `newgl:credit-copy:v1:${kind}`;
    try {
      const stored = window.localStorage.getItem(key);
      if (!stored) return;
      window.localStorage.removeItem(key);
      const draft = JSON.parse(stored) as { payee?: string; memo?: string; documentId?: string; lines?: { accountId?: string; description?: string; amount?: string }[] };
      setMemo(draft.memo ?? "");
      setCopiedPayee(draft.payee ?? "");
      sourceDocument.current = draft.documentId ?? "";
      if (draft.lines?.length) setLines(draft.lines.map((l, i) => ({ id: i + 1, accountId: l.accountId ?? "", description: l.description ?? "", amount: l.amount ?? "" })));
    } catch {
      // nothing to copy
    }
  }, [kind, params]);
  useEffect(() => {
    if (!copiedPayee) return;
    const pool = rules.contact === "customer" ? customers : vendors;
    const match = pool.find((c) => c.name.toLowerCase() === copiedPayee.toLowerCase());
    if (match) {
      setPayee(match.name);
      setCopiedPayee("");
    }
  }, [copiedPayee, customers, vendors, rules.contact]);

  const label = (a: Account) => ({ value: a.id, label: a.name, rightLabel: ACCOUNT_CATEGORY_LABELS[a.category] });
  const cardOptions = useMemo(() => accounts.filter((a) => a.category === "CREDIT_CARD").map(label), [accounts]);
  const bankOptions = useMemo(() => accounts.filter((a) => a.category === "BANK").map(label), [accounts]);
  const lineOptions = useMemo(
    () =>
      accounts
        .filter((a) => (kind === "creditmemo" ? ["INCOME", "OTHER_INCOME"].includes(a.category) : !["ACCOUNTS_PAYABLE", "ACCOUNTS_RECEIVABLE"].includes(a.category)) && a.id !== accountId)
        .map(label),
    [accounts, kind, accountId]
  );
  // A credit memo can also be written against a product or service: it uses that item's income account.
  const creditLineOptions = useMemo(() => {
    if (kind !== "creditmemo") return lineOptions;
    const items = products
      .filter((p) => p.status === "ACTIVE" && p.incomeAccountId)
      .map((p) => ({ value: `product:${p.id}`, label: p.name, rightLabel: p.type === "SERVICE" ? "Service" : "Product" }));
    return [...items, ...lineOptions];
  }, [kind, products, lineOptions]);
  const payeeOptions = useMemo(() => {
    const pool = rules.contact === "customer" ? customers : rules.contact === "vendor" ? vendors : [];
    const options = pool.map((c) => ({ value: c.name, label: c.name, rightLabel: rules.contact === "customer" ? "Customer" : "Vendor" }));
    return payee && !options.some((o) => o.value === payee) ? [{ value: payee, label: payee, rightLabel: "" }, ...options] : options;
  }, [customers, vendors, payee, rules.contact]);

  const total = kind === "paydown" ? cents(amount) : lines.reduce((sum, l) => sum + cents(l.amount), 0);
  const updateLine = (id: number, patch: Partial<Line>) => setLines((current) => current.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const closePage = () => leaveFormPage(router);

  // The same line tools the expense and bill forms have.
  const blank = (): Line => ({ id: 0, accountId: "", description: "", amount: "" });
  const renumber = (rows: Line[]) => rows.map((l, i) => ({ ...l, id: i + 1 }));
  const clearAllLines = () => setLines(blankLines());
  const clearZeroLines = () =>
    setLines((current) => {
      const kept = current.filter((l) => cents(l.amount) > 0 || l.accountId || l.description);
      return renumber(kept.length >= 2 ? kept : [...kept, ...Array.from({ length: 2 - kept.length }, blank)]);
    });
  const copyDown = (field: "accountId" | "description") =>
    setLines((current) => {
      const at = current.findIndex((l) => l.id === activeLineId);
      if (at < 0) return current;
      return current.map((l, i) => (i > at ? { ...l, [field]: current[at]![field] } : l));
    });
  const allocateExtraCost = () => {
    const text = window.prompt("Extra cost to spread over the lines by amount", "");
    const extra = Math.round(Number(text) * 100);
    if (!text || !Number.isFinite(extra) || extra === 0) return;
    if (!lines.some((l) => cents(l.amount) > 0)) return toast({ variant: "error", title: "Enter amounts on the lines first" });
    setLines((current) => {
      const next = allocateCost(current.map((l) => cents(l.amount)), extra);
      return current.map((l, i) => (cents(l.amount) > 0 ? { ...l, amount: (next[i]! / 100).toFixed(2) } : l));
    });
  };
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "";
  const download = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };
  const exportCsv = () => {
    const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const rows = [[rules.lineLabel, "Description", "Amount"], ...lines.filter((l) => l.accountId || l.description || l.amount).map((l) => [accountName(l.accountId), l.description, l.amount])];
    download(`${kind}-lines.csv`, rows.map((r) => r.map(escape).join(",")).join("\n"));
  };
  const applyPasted = (pasted: PastedLine[]) => {
    if (pasted.length === 0) return;
    const next = pasted.map((p, i) => ({ id: i + 1, accountId: p.categoryAccountId, description: p.description, amount: p.amount }));
    while (next.length < 3) next.push({ ...blank(), id: next.length + 1 });
    setLines(next);
    const missing = pasted.filter((p) => !p.categoryAccountId).length;
    if (missing > 0) toast({ variant: "info", title: missing === 1 ? "1 line still needs an account" : `${missing} lines still need an account` });
  };
  const exportAccountList = () => download("accounts.csv", ["Account", ...lineOptions.map((o) => `"${o.label.replaceAll('"', '""')}"`)].join("\n"));

  async function ensure(category: "ACCOUNTS_PAYABLE" | "ACCOUNTS_RECEIVABLE") {
    const found = category === "ACCOUNTS_PAYABLE" ? findPayableAccount(accounts) : findReceivableAccount(accounts);
    if (found) return found.id;
    const name = category === "ACCOUNTS_PAYABLE" ? "Accounts Payable" : "Accounts Receivable";
    return (await services.accountService.createAccount({ code: nextAccountCode(accounts), name, category, currency: "USD" })).id;
  }

  /** The saved form as a page: what Print shows and Send emails. */
  const pageHtml = (body: unknown) => transactionPrintHtml({ id: "", ...(body as object) } as Transaction, accounts, activeCompany?.label || activeCompany?.name || "");

  /** `then`: leave, start a new one, print it, email it, or save the entry as a recurring template. */
  async function save(after: "close" | "new" | "print" | "send" | "template") {
    setError(null);
    if (!date) return setError("Enter the date.");
    if (kind === "paydown" ? !accountId || !bankId : false) return setError("Choose the credit card and the bank account.");
    if (kind === "paydown" && accountId === bankId) return setError("Choose two different accounts.");
    if (kind === "cccredit" && !accountId) return setError("Choose the credit card.");
    if (kind !== "paydown" && !payee.trim()) return setError(`Choose a ${rules.payeeLabel.toLowerCase()}.`);
    if (total <= 0) return setError("Enter an amount.");
    const used = lines.filter((l) => cents(l.amount) > 0);
    if (kind !== "paydown" && used.some((l) => !l.accountId)) return setError("Choose an account on every line that has an amount.");
    const head = after === "template" ? tpl.buildBody() : null;
    if (head && "error" in head) return setError(head.error);
    setSaving(true);
    try {
      const control = kind === "creditmemo" ? await ensure("ACCOUNTS_RECEIVABLE") : kind === "vendorcredit" ? await ensure("ACCOUNTS_PAYABLE") : accountId;
      const postings = creditPostings(kind, {
        control,
        bankId,
        lines: used.map((l) => ({ accountId: l.accountId, amountCents: cents(l.amount), description: l.description.trim() || undefined })),
        totalCents: total
      });
      const body = {
        type: rules.type as Transaction["type"],
        transactionDate: date,
        referenceNumber: refNo.trim() || undefined,
        memo: memo.trim() || undefined,
        payee: payee.trim() || undefined,
        accountLabel: accounts.find((a) => a.id === control)?.name,
        sourceAccountId: kind === "paydown" ? bankId : control,
        details: formDetails({}),
        postings
      };
      // Print shows the form as it stands; nothing is saved.
      if (after === "print") return printHtml(pageHtml(body));
      if (head) {
        const template = {
          ...head,
          payload: { referenceNumber: body.referenceNumber, memo: body.memo, payee: body.payee, accountLabel: body.accountLabel, sourceAccountId: body.sourceAccountId, postings: body.postings },
          formState: { payee, accountId, memo, lines: used }
        };
        if (tpl.id) await updateRecurring(tpl.id, template);
        else await createRecurring({ ...template, kind: rules.type as "CREDIT_MEMO" | "VENDOR_CREDIT" | "CREDIT_CARD_CREDIT" });
        toast({ variant: "success", title: "Recurring template saved" });
        return closePage();
      }
      const saved = loaded
        ? await services.transactionService.updateTransaction(loaded.id, body)
        : await services.transactionService.postTransaction((await services.transactionService.createTransaction(body)).id);
      if (useTplId) {
        await advanceRecurring(useTplId).catch(() => toast({ variant: "error", title: "Saved, but the recurring template's next date did not move" }));
        setUseTplId(null);
      }
      if (sourceDocument.current) {
        await updateDocument(sourceDocument.current, { status: "CLOSED", convertedId: saved.id }).catch(() => toast({ variant: "error", title: "Saved, but the delayed credit is still open" }));
        sourceDocument.current = "";
      }
      toast({ variant: "success", title: rules.doneLabel });
      if (after === "send") {
        const company = activeCompany?.label || activeCompany?.name || "";
        const number = refNo.trim();
        const contact = (rules.contact === "customer" ? customers : vendors).find((c) => c.name === payee);
        setEmailRequest({
          kind: "OTHER",
          relatedId: saved.id,
          to: contact?.email ?? "",
          subject: `${rules.title}${number ? ` ${number}` : ""} from ${company}`,
          message: `Hi ${payee},\n\nPlease find your ${rules.title.toLowerCase()}${number ? ` ${number}` : ""} below.\n\nThank you.`,
          summary: `${rules.title}${number ? ` ${number}` : ""}, ${money(total / 100)}`,
          html: pageHtml(body)
        });
      } else if (after === "close") closePage();
      else {
        setLines(blankLines());
        setAmount("");
        setRefNo("");
        setMemo("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not save this ${rules.title.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  }

  const footer = tpl.active ? (
    <div className="ml-auto flex items-center gap-4">
      <button type="button" onClick={() => { tpl.cancel(); setError(null); }} className={OUTLINE_BUTTON}>Cancel make recurring</button>
      <Button variant="primary" disabled={saving} onClick={() => void save("template")}>{saving ? "Saving..." : "Save template"}</Button>
    </div>
  ) : (
    <div className="ml-auto flex items-center gap-4">
      {kind === "paydown" ? null : (
        <>
          <button type="button" disabled={saving} onClick={() => void save("print")} className={LINK_BUTTON}>Print</button>
          {loaded ? null : <button type="button" onClick={() => tpl.start(date)} className={LINK_BUTTON}>Make recurring</button>}
          <button type="button" disabled={saving || !externalServices.email} title={externalServices.email ? undefined : OFF_REASON.email} onClick={() => void save("send")} className={`${LINK_BUTTON} disabled:opacity-50`}>Save and send</button>
        </>
      )}
      <button type="button" onClick={closePage} className={OUTLINE_BUTTON}>Cancel</button>
      {loaded ? null : <button type="button" disabled={saving} onClick={() => void save("new")} className={OUTLINE_BUTTON}>Save and new</button>}
      <Button variant="primary" disabled={saving || Boolean(txnId && !loaded && !loadError)} onClick={() => void save("close")}>{saving ? "Saving..." : "Save and close"}</Button>
    </div>
  );

  return (
    <FullScreenFormShell title={rules.title} onClose={closePage} footer={footer} hideSettings>
      <div className="mx-auto max-w-[1100px] space-y-6 px-6 py-6">
        {loadError ? <p role="alert" className="text-sm text-[var(--color-negative)]">{loadError}</p> : null}
        {error ? <p role="alert" className="text-sm text-[var(--color-negative)]">{error}</p> : null}
        <ExpensePasteModal open={pasteOpen} accounts={lineOptions.map((o) => ({ id: o.value, name: o.label }))} onClose={() => setPasteOpen(false)} onApply={applyPasted} onExportList={exportAccountList} />
        <SendEmailDialog request={emailRequest} onClose={() => { setEmailRequest(null); closePage(); }} />
        {tpl.active ? (
          <div>
            <p className="mb-3 text-sm font-semibold text-[var(--color-text-global)]">Recurring {rules.title}</p>
            <RecurringNameRow tpl={tpl} />
            <RecurringIntervalRow tpl={tpl} />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-6">
          {kind === "paydown" ? null : (
            <div className="w-[320px]">
              <span className={LABEL}>{rules.payeeLabel}</span>
              <Select value={payee} onChange={setPayee} options={payeeOptions} placeholder={`Choose a ${rules.payeeLabel.toLowerCase()}`} allowCustomValue={false} />
            </div>
          )}
          {kind === "cccredit" || kind === "paydown" ? (
            <div className="w-[320px]">
              <span className={LABEL}>Credit card</span>
              <Select value={accountId} onChange={setAccountId} options={cardOptions} placeholder="Select credit card" allowCustomValue={false} />
            </div>
          ) : null}
          {kind === "paydown" ? (
            <div className="w-[320px]">
              <span className={LABEL}>Pay from bank account</span>
              <Select value={bankId} onChange={setBankId} options={bankOptions} placeholder="Select bank account" allowCustomValue={false} />
            </div>
          ) : null}
          <div>
            <label className={LABEL} htmlFor="credit-date">Date</label>
            <DateField id="credit-date" value={date} onChange={setDate} className="w-[200px]" />
          </div>
          <div>
            <label className={LABEL} htmlFor="credit-ref">{kind === "paydown" ? "Ref no." : "Credit no."}</label>
            <InputField id="credit-ref" value={refNo} onChange={(event) => setRefNo(event.target.value)} className="w-[200px]" />
          </div>
        </div>

        {kind === "paydown" ? (
          <div>
            <label className={LABEL} htmlFor="credit-amount">Amount</label>
            <InputField id="credit-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="w-[200px]" />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-divider-tertiary)]">
                <th className="w-10 px-2 py-2">#</th>
                <th className="px-2 py-2">{rules.lineLabel}</th>
                <th className="px-2 py-2">Description</th>
                <th className="w-40 px-2 py-2 text-right">Amount</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={line.id} onFocus={() => setActiveLineId(line.id)} className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="px-2 py-2">{index + 1}</td>
                  <td className="px-2 py-2"><Select value={line.accountId} onChange={(v) => updateLine(line.id, { accountId: v.startsWith("product:") ? (products.find((p) => `product:${p.id}` === v)?.incomeAccountId ?? "") : v })} options={creditLineOptions} placeholder="" allowCustomValue={false} /></td>
                  <td className="px-2 py-2"><InputField aria-label={`Line ${index + 1} description`} value={line.description} onChange={(event) => updateLine(line.id, { description: event.target.value })} /></td>
                  <td className="px-2 py-2"><InputField aria-label={`Line ${index + 1} amount`} inputMode="decimal" value={line.amount} onChange={(event) => updateLine(line.id, { amount: event.target.value })} className="text-right" /></td>
                  <td className="px-2 py-2">
                    <button type="button" aria-label={`Delete line ${index + 1}`} onClick={() => setLines((current) => (current.length > 1 ? current.filter((l) => l.id !== line.id) : current))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {kind === "paydown" ? null : (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setLines((current) => [...current, { id: Math.max(0, ...current.map((l) => l.id)) + 1, accountId: "", description: "", amount: "" }])} className="mr-2 text-sm font-medium text-[var(--color-ui-primary)] hover:underline">+ Add lines</button>
            <button type="button" className={RT_BUTTON} onClick={clearAllLines}>Clear all lines</button>
            <button type="button" className={RT_BUTTON} onClick={clearZeroLines}>Clear 0 Value Lines</button>
            <button type="button" className={RT_BUTTON} onClick={allocateExtraCost}>Allocate extra cost</button>
            <button type="button" disabled={activeLineId === null} title="Click a line first, then copy its value to all the lines below" className={RT_BUTTON} onClick={() => copyDown("accountId")}>Copy category down</button>
            <button type="button" disabled={activeLineId === null} title="Click a line first, then copy its value to all the lines below" className={RT_BUTTON} onClick={() => copyDown("description")}>Copy description down</button>
            <button type="button" className={RT_BUTTON} onClick={exportCsv}>Export CSV</button>
            <button type="button" className={RT_BUTTON} onClick={() => setPasteOpen(true)}>Paste From Excel</button>
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="w-[480px]">
            <label className={LABEL} htmlFor="credit-memo">Memo</label>
            <textarea id="credit-memo" value={memo} onChange={(event) => setMemo(event.target.value)} rows={3} className="w-full rounded-md border border-[var(--color-divider-secondary)] bg-transparent p-3" />
          </div>
          <p className="text-lg"><strong>Total</strong> {money(total / 100)}</p>
        </div>
      </div>
    </FullScreenFormShell>
  );
}
