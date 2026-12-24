"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { DocumentFormDrawer } from "@/components/documents/document-form-drawer";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { BILL_COPY_KEY } from "@/components/expenses-bills/transaction-form-modal";
import { useCompany } from "@/lib/company/company-provider";
import { DOCUMENT_KINDS, documentCopyKey, type CopiedDraft, type KindConfig } from "@/lib/documents/kinds";
import { useCustomers } from "@/lib/hooks/use-customers";
import { useProductsServices } from "@/lib/hooks/use-products-services";
import { useVendors } from "@/lib/hooks/use-vendors";
import { createDocument, deleteDocument, listDocuments, updateDocument, type DocumentInput, type DocumentKind, type NonPostingDocument } from "@/lib/services/documents-service";
import { createInvoice } from "@/lib/services/invoices-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";
import { useUrlState } from "@/lib/url-state";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const TH = "px-2 pb-[5px] pt-2 text-left align-middle";
const TD = "border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]";
const LINK = "font-medium text-[var(--color-link-action)] hover:underline";

function inThirtyDays(): string {
  const date = new Date(`${localTodayIso()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 30);
  return date.toISOString().slice(0, 10);
}

/** The list of one kind of non-posting document, with create, edit, close and turn-into-the-real-thing. */
export function DocumentsPage({ kind }: { kind: DocumentKind }) {
  const config: KindConfig = DOCUMENT_KINDS[kind];
  const router = useRouter();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const services = useMemo(() => getServiceContainer(), []);
  const customers = useCustomers();
  const vendors = useVendors();
  const { items: productsServices } = useProductsServices();
  const contacts = config.contact === "vendor" ? vendors : customers;
  const [documents, setDocuments] = useState<NonPostingDocument[] | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<NonPostingDocument | "new" | null>(null);
  const [copied, setCopied] = useState<CopiedDraft | undefined>();
  const [busy, setBusy] = useState("");

  const load = useCallback(() => listDocuments(kind).then(setDocuments).catch(() => setFailed(true)), [kind]);
  useEffect(() => {
    void load();
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [load, services, activeCompany?.name]);

  // ?new=1 opens the form; with &copy=1 it starts from what another form left (used once).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== "1") return;
    if (params.get("copy") === "1") {
      try {
        const stored = window.localStorage.getItem(documentCopyKey(kind));
        window.localStorage.removeItem(documentCopyKey(kind));
        if (stored) setCopied(JSON.parse(stored) as CopiedDraft);
      } catch {
        // storage unavailable: an empty form
      }
    }
    setEditing("new");
    window.history.replaceState(null, "", window.location.pathname);
  }, [kind]);

  const contactName = (id: string) => contacts.items.find((c) => c.id === id)?.name ?? "Unknown";
  const close = () => {
    setEditing(null);
    setCopied(undefined);
  };
  const fail = (title: string) => (err: unknown) => toast({ variant: "error", title, description: err instanceof Error ? err.message : undefined });

  async function save(input: DocumentInput) {
    try {
      if (editing && editing !== "new") {
        const { kind: _kind, ...patch } = input;
        await updateDocument(editing.id, patch);
      } else await createDocument(input);
      close();
      await load();
      toast({ variant: "success", title: `${config.title} saved` });
    } catch (err) {
      fail(`Could not save this ${config.title.toLowerCase()}`)(err);
    }
  }

  async function convert(document: NonPostingDocument) {
    setBusy(document.id);
    try {
      if (kind === "SALES_ORDER" || kind === "DELAYED_CHARGE") {
        const invoice = await createInvoice({
          customerId: document.contactId,
          lines: document.lines.map(({ accountId: _accountId, ...line }) => line),
          taxRate: document.taxRate ?? 0,
          invoiceDate: localTodayIso(),
          dueDate: inThirtyDays(),
          amount: document.amount,
          memo: document.memo
        });
        await updateDocument(document.id, { status: "CLOSED", convertedId: invoice.id });
        await load();
        toast({ variant: "success", title: `Invoice ${invoice.invoiceNumber ?? ""} created`.replace("  ", " ") });
        return;
      }
      // Purchase orders and delayed credits open the real form filled in; saving it there closes this one.
      const name = contactName(document.contactId);
      if (kind === "PURCHASE_ORDER") {
        const lines = document.lines.map((l) => ({ categoryAccountId: l.accountId ?? "", description: l.description ?? "", amount: l.amount.toFixed(2) }));
        window.localStorage.setItem(BILL_COPY_KEY, JSON.stringify({ payee: name, memo: document.memo ?? "", lines, documentId: document.id }));
        router.push("/all-apps/expenses-bills/bills?new=1&copy=1");
        return;
      }
      const salesIncome = accounts.find((a) => a.name === "Sales Income")?.id ?? "";
      const lines = document.lines.map((l) => {
        const item = productsServices.find((p) => p.id === l.productServiceId);
        return { accountId: item?.incomeAccountId ?? salesIncome, description: l.description ?? item?.name ?? "", amount: l.amount.toFixed(2) };
      });
      window.localStorage.setItem("newgl:credit-copy:v1:creditmemo", JSON.stringify({ payee: name, memo: document.memo ?? "", lines, documentId: document.id }));
      router.push("/creditmemo?copy=1");
    } catch (err) {
      fail(`Could not ${config.convertLabel.toLowerCase()}`)(err);
    } finally {
      setBusy("");
    }
  }

  const setStatus = (document: NonPostingDocument, status: "OPEN" | "CLOSED") =>
    updateDocument(document.id, { status }).then(load).catch(fail("Could not change the status"));

  // RIGHTTOOL #225 PO Status Manager
  // RightTool "PO Status Manager": filter by status and change many at once.
  const [statusFilter, setStatusFilter] = useUrlState<"ALL" | "OPEN" | "CLOSED">("status", "ALL", ["ALL", "OPEN", "CLOSED"]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const tickDoc = useRangeSelect(() => shown.map((d) => d.id), setTicked);
  const shown = (documents ?? []).filter((d) => statusFilter === "ALL" || d.status === statusFilter);
  async function batch(action: "OPEN" | "CLOSED" | "DELETE") {
    const list = shown.filter((d) => ticked.has(d.id));
    if (list.length === 0) return;
    if (action === "DELETE" && !window.confirm(`Delete ${list.length} ${list.length === 1 ? config.title.toLowerCase() : config.plural.toLowerCase()}?`)) return;
    let done = 0;
    for (const d of list) { try { if (action === "DELETE") await deleteDocument(d.id); else await updateDocument(d.id, { status: action }); done += 1; } catch { /* counted below */ } }
    setTicked(new Set());
    await load();
    toast(done === list.length ? { variant: "success", title: `${done} updated` } : { variant: "error", title: `${done} of ${list.length} updated` });
  }

  function remove(document: NonPostingDocument) {
    if (!window.confirm(`Delete this ${config.title.toLowerCase()} for ${contactName(document.contactId)}?`)) return;
    deleteDocument(document.id).then(load).then(() => toast({ variant: "success", title: `${config.title} deleted` })).catch(fail("Could not delete it"));
  }

  return (
    <>
      <PageBreadcrumb section={config.contact === "vendor" ? "Expenses & Bills" : "Customer Hub"} title={config.plural} />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>{config.plural}</h1>
        <Button variant="primary" onClick={() => setEditing("new")}>Create {config.title.toLowerCase()}</Button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        {(["ALL", "OPEN", "CLOSED"] as const).map((v) => <button key={v} type="button" aria-pressed={statusFilter === v} onClick={() => { setStatusFilter(v); setTicked(new Set()); }} className={`rounded-full border px-3 py-1 ${statusFilter === v ? "border-[var(--color-qbo-green)] font-medium text-[var(--color-text-global)]" : "border-[var(--color-divider-tertiary)]"}`}>{v === "ALL" ? "All" : v === "OPEN" ? "Open" : "Closed"}</button>)}
        {ticked.size > 0 ? (<>
          <span className="ml-3 font-medium">{ticked.size} selected</span>
          <Button size="sm" variant="secondary" onClick={() => void batch("CLOSED")}>Close</Button>
          <Button size="sm" variant="secondary" onClick={() => void batch("OPEN")}>Reopen</Button>
          <Button size="sm" variant="secondary" onClick={() => void batch("DELETE")}>Delete</Button>
        </>) : null}
      </div>
      <div className="tw-override overflow-auto rounded-lg border border-[var(--color-divider-tertiary)]">
        <table className="w-full min-w-[800px] border-collapse text-sm">
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className={`w-8 ${TH}`}><input type="checkbox" aria-label="Select all" checked={shown.length > 0 && shown.every((d) => ticked.has(d.id))} onChange={(e) => setTicked(e.target.checked ? new Set(shown.map((d) => d.id)) : new Set())} /></th>
              <th className={TH}>Date</th>
              <th className={`border-l-custom ${TH}`}>No.</th>
              <th className={`border-l-custom ${TH}`}>{config.contact === "vendor" ? "Vendor" : "Customer"}</th>
              <th className={`border-l-custom ${TH}`}>Memo</th>
              <th className={`border-l-custom ${TH} !text-right`}>Amount</th>
              <th className={`border-l-custom ${TH}`}>Status</th>
              <th className={`border-l-custom ${TH} !text-right`}>Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {failed || documents === null || documents.length === 0 ? (
              <tr><td colSpan={8} className="py-10 text-center text-[var(--color-text-primary)]">{failed ? "These couldn't be loaded. Refresh to try again." : documents === null ? "Loading…" : `No ${config.plural.toLowerCase()} yet.`}</td></tr>
            ) : shown.map((document) => (
              <tr key={document.id} className="border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                <td className="p-2 align-top"><input type="checkbox" aria-label="Select" checked={ticked.has(document.id)} onMouseDown={keepShiftClick} onChange={(e) => tickDoc(document.id, e.target.checked, e)} /></td>
                <td className="p-2 align-top text-[13px] text-[var(--color-text-primary)]">{formatUsDate(document.docDate)}</td>
                <td className={TD}>{document.docNumber || "--"}</td>
                <td className={`${TD} font-medium`}>{contactName(document.contactId)}</td>
                <td className={TD}>{document.memo || "--"}</td>
                <td className={`${TD} !text-right`}>{money(document.amount)}</td>
                <td className={TD}>{document.status === "OPEN" ? "Open" : "Closed"}</td>
                <td className={`${TD} !text-right`}>
                  <div className="flex justify-end gap-3">
                    {document.status === "OPEN" ? (
                      <>
                        <button type="button" disabled={busy === document.id} onClick={() => void convert(document)} className={LINK}>{config.convertLabel}</button>
                        <button type="button" onClick={() => setEditing(document)} className={LINK}>Edit</button>
                        <button type="button" onClick={() => void setStatus(document, "CLOSED")} className={LINK}>Close</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => void setStatus(document, "OPEN")} className={LINK}>Reopen</button>
                    )}
                    <button type="button" onClick={() => remove(document)} className="font-medium text-[var(--color-negative)] hover:underline">Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mounted once the contacts are in, so a copied draft can pick its contact by name. */}
      {editing && (contacts.hydrated || contacts.items.length > 0) ? (
        <DocumentFormDrawer
          config={config}
          contacts={contacts.items}
          productsServices={productsServices}
          accounts={accounts}
          document={editing === "new" ? undefined : editing}
          copied={editing === "new" ? copied : undefined}
          onSave={save}
          onClose={close}
        />
      ) : null}
    </>
  );
}
