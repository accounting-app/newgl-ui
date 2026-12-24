"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { clearContactBalance } from "@/lib/vendors/inactive-adjustment";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { CreateInvoiceInput } from "@/lib/services/invoices-service";
import { UnlistedPayeesBanner } from "@/components/shared/unlisted-payees-banner";
import { localTodayIso } from "@/shared/utils/date";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Printer, Search, Share, SlidersHorizontal } from "lucide-react";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Modal } from "@/components/ui/modal";
import { BatchMergeModal } from "@/components/accounting/batch-merge-modal";
import { Select } from "@/components/ui/select";
import { confirmMakeInactive } from "@/lib/vendors/make-inactive";
import { copiedContactValues, takeCopiedContact } from "@/lib/contacts/copy-contact";
import { useReceivableBalances } from "@/lib/hooks/use-receivable-balances";
import { openingBalanceLocked } from "@/lib/contacts/opening-balance-lock";
import { balanceFor } from "@/lib/accounting/vendor-balance";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { InputField } from "@/components/ui/input-field";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { InvoiceFormDrawer } from "@/components/sales/invoice-form-drawer";
import { useSalesData } from "@/components/sales/use-sales-data";
import { ImportCustomersModal } from "@/components/customer-hub/import-customers-modal";
import type { Invoice } from "@/lib/services/invoices-service";
import { CustomerEditDrawer } from "@/components/accounting/customer-edit-drawer";
import type { CustomerForm } from "@/lib/customers/customer-form";
import type { CreateCustomerInput, Customer, CustomerTerms, UpdateCustomerInput } from "@/lib/services/customers-service";
import { useUrlState } from "@/lib/url-state";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type ColumnId = "companyName" | "address" | "phone" | "email" | "attachments";
const COLUMN_LABELS: Record<ColumnId, string> = {
  companyName: "Company name",
  address: "Address",
  phone: "Phone",
  email: "Email",
  attachments: "Attachments"
};
const DEFAULT_COLUMNS: ColumnId[] = ["companyName", "phone"];

type SortKey = "name" | "companyName" | "openBalance";

// Phase 1.5, Step 6: real customers (Invoices/Estimates below are still
// local-only, their own steps later). "Check out the new view with
// filters" and per-invoice/credit balance detail beyond a plain sum are
// honestly disabled -- see each control's title.
const LAST_CLICK_KEY = "newgl:customers:last-click";

// RIGHTTOOL #234 Customer Manager (covered by this page)
export function CustomersPage() {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { customers, invoices, productsServices, estimates, addCustomerRecord, updateCustomer, mergeCustomer, addInvoice, addCustomer, refreshInvoices } = useSalesData();

  const [summaryOpen, setSummaryOpen] = useState(true);
  // "Jump to Last Click": the customer you last opened (kept for the browser tab), so you can find your place again.
  const [lastClickId, setLastClickId] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  useEffect(() => { setLastClickId(window.sessionStorage.getItem(LAST_CLICK_KEY)); }, []);
  const [search, setSearch] = useUrlState("q", "");
  // The Add / Edit customer panel: a customer to edit, "new" to add one, or null when closed.
  const [panel, setPanel] = useState<Customer | "new" | null>(null);
  // Fields carried over from a vendor ("Copy Info To Customer") for the New customer panel.
  const [copiedValues, setCopiedValues] = useState<Partial<CustomerForm> | undefined>(undefined);
  const [newCustomerMenuOpen, setNewCustomerMenuOpen] = useState(false);
  const newCustomerMenuRef = useRef<HTMLDivElement>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [invoiceDrawerFor, setInvoiceDrawerFor] = useState<string | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (newCustomerMenuRef.current && !newCustomerMenuRef.current.contains(event.target as Node)) setNewCustomerMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // The "+" on a customer page lands here with ?new=1 and opens the new-customer form.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== "1" && params.get("addNew") !== "true") return;
    const copied = params.get("copy") === "1" ? takeCopiedContact() : null;
    if (copied) setCopiedValues(copiedContactValues(copied));
    setPanel("new");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const settingsKey = activeCompany ? companyScopedKey(activeCompany.name, "customers-list-settings") : "newgl:phase1:pending:customers-list-settings";
  const [listSettings, setListSettings] = usePersistedJSON(settingsKey, { columns: DEFAULT_COLUMNS, includeInactive: false });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) setSettingsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [settingsOpen]);
  function toggleColumn(id: ColumnId, checked: boolean) {
    setListSettings((c) => ({ ...c, columns: checked ? [...c.columns, id] : c.columns.filter((x) => x !== id) }));
  }

  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  // What each customer owes comes from the ledger's Accounts Receivable entries (as in QuickBooks), so a
  // payment with no invoice behind it shows as a negative balance.
  const { balances } = useReceivableBalances();
  const openBalanceByCustomer = useMemo(() => new Map(customers.map((c) => [c.id, balanceFor(balances, c.name)])), [customers, balances]);

  const estimatesOpen = useMemo(() => estimates.filter((e) => e.status === "OPEN"), [estimates]);
  const estimatesOpenTotal = useMemo(() => estimatesOpen.reduce((sum, e) => sum + e.amount, 0), [estimatesOpen]);
  const overdueInvoices = useMemo(() => {
    const today = localTodayIso();
    return invoices.filter((i) => i.status === "OPEN" && i.dueDate < today);
  }, [invoices]);
  const overdueTotal = useMemo(() => overdueInvoices.reduce((sum, i) => sum + i.openBalance, 0), [overdueInvoices]);
  const openInvoices = useMemo(() => invoices.filter((i) => i.status === "OPEN"), [invoices]);
  const openTotal = useMemo(() => openInvoices.reduce((sum, i) => sum + i.openBalance, 0), [openInvoices]);
  const recentlyPaid = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return invoices.filter((i) => i.status === "PAID" && new Date(i.createdAt).getTime() >= cutoff);
  }, [invoices]);
  const recentlyPaidTotal = useMemo(() => recentlyPaid.reduce((sum, i) => sum + i.amount, 0), [recentlyPaid]);

  const visibleCustomers = useMemo(() => {
    const filtered = customers.filter(
      (c) => (listSettings.includeInactive || c.status === "ACTIVE") && (search.trim() === "" || c.name.toLowerCase().includes(search.trim().toLowerCase()))
    );
    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === "name") diff = a.name.localeCompare(b.name);
      else if (sortKey === "companyName") diff = (a.companyName ?? "").localeCompare(b.companyName ?? "");
      else diff = (openBalanceByCustomer.get(a.id) ?? 0) - (openBalanceByCustomer.get(b.id) ?? 0);
      return sortDir === "asc" ? diff : -diff;
    });
  }, [customers, search, listSettings.includeInactive, sortKey, sortDir, openBalanceByCustomer]);

  const PAGE_SIZE = 50;
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [search, listSettings.includeInactive]);
  const totalPages = Math.max(1, Math.ceil(visibleCustomers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = visibleCustomers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, visibleCustomers.length);
  const pageRows = visibleCustomers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function jumpToLastClick() {
    const index = visibleCustomers.findIndex((c) => c.id === lastClickId);
    if (index < 0 || lastClickId === null) return;
    setPage(Math.floor(index / PAGE_SIZE) + 1);
    setFlashId(lastClickId);
    window.setTimeout(() => document.getElementById(`customer-row-${lastClickId}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
    window.setTimeout(() => setFlashId(null), 2000);
  }

  // -- Row selection, Print, Export and batch actions --
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set()), [search, listSettings.includeInactive]);
  const tickRow = useRangeSelect(useMemo(() => visibleCustomers.map((c) => c.id), [visibleCustomers]), setSelected);
  function toggleRow(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const selectedCustomers = visibleCustomers.filter((c) => selected.has(c.id));
  const outputCustomers = selectedCustomers.length > 0 ? selectedCustomers : visibleCustomers;
  function listData(): ListData {
    const columns = (Object.keys(COLUMN_LABELS) as ColumnId[]).filter((id) => listSettings.columns.includes(id) && id !== "attachments");
    const value = (id: ColumnId, c: (typeof visibleCustomers)[number]) => (id === "companyName" ? c.companyName : id === "address" ? c.address : id === "phone" ? c.phone : id === "email" ? c.email : "") ?? "";
    return {
      title: "Customers",
      columns: ["Name", ...columns.map((id) => COLUMN_LABELS[id]), "Open balance"],
      rows: outputCustomers.map((c) => [c.name, ...columns.map((id) => value(id, c)), formatMoney(openBalanceByCustomer.get(c.id) ?? 0)])
    };
  }
  // A customer with a balance gets an adjusting entry that also closes their open invoices.
  async function clearBalance(customer: { id: string; name: string }): Promise<string | null> {
    const owed = openBalanceByCustomer.get(customer.id) ?? 0;
    if (owed === 0) return null;
    const services = getServiceContainer();
    const open = invoices.filter((i) => i.customerId === customer.id && i.status === "OPEN");
    const problem = await clearContactBalance(services, await services.accountService.listAccounts(), "customer", customer.name, owed, localTodayIso(), open);
    // The adjustment paid off invoices: reload them so the totals above the list are right.
    await refreshInvoices();
    return problem;
  }
  async function setSelectedActive(active: boolean) {
    const targets = selectedCustomers.filter((c) => (c.status === "ACTIVE") !== active);
    if (targets.length === 0) {
      toast({ variant: "info", title: active ? "Those customers are already active" : "Those customers are already inactive" });
      return;
    }
    if (!active && !(await confirmMakeInactive(targets.filter((c) => (openBalanceByCustomer.get(c.id) ?? 0) !== 0).map((c) => c.name), "customer"))) return;
    let done = 0;
    for (const c of targets) {
      try {
        if (!active && (await clearBalance(c))) continue;
        await updateCustomer(c.id, { status: active ? "ACTIVE" : "ARCHIVED" });
        done += 1;
      } catch {
        // counted below
      }
    }
    setSelected(new Set());
    toast(
      done === targets.length
        ? { variant: "success", title: `${done} ${done === 1 ? "customer" : "customers"} made ${active ? "active" : "inactive"}` }
        : { variant: "error", title: `Updated ${done} of ${targets.length} customers` }
    );
  }

  // -- Batch Edit Customers: one change on every ticked customer (only the status can change in bulk) --
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchStatus, setBatchStatus] = useState("");
  const [batchTerms, setBatchTerms] = useState("");
  const [batchTax, setBatchTax] = useState("");
  const [batchParent, setBatchParent] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  // RIGHTTOOL #213 Batch Edit Customer/Vendors
  async function applyBatchEdit() {
    const patch: UpdateCustomerInput = {};
    if (batchTerms) patch.terms = batchTerms as CustomerTerms;
    if (batchTax) patch.taxExempt = batchTax === "exempt";
    if (batchParent === "none") { patch.isSubCustomer = false; patch.parentCustomerId = null; }
    else if (batchParent) { patch.isSubCustomer = true; patch.parentCustomerId = batchParent; }
    if (batchStatus === "" && Object.keys(patch).length === 0) return;
    setBatchSaving(true);
    if (Object.keys(patch).length > 0) {
      let done = 0;
      const targets = selectedCustomers.filter((c) => c.id !== batchParent);
      for (const c of targets) {
        try { await updateCustomer(c.id, patch); done += 1; } catch { /* counted below */ }
      }
      toast(done === targets.length ? { variant: "success", title: `${done} ${done === 1 ? "customer" : "customers"} updated` } : { variant: "error", title: `Updated ${done} of ${targets.length} customers` });
    }
    if (batchStatus !== "") await setSelectedActive(batchStatus === "active");
    setBatchSaving(false);
    setBatchOpen(false);
    setBatchStatus("");
    setBatchTerms("");
    setBatchTax("");
    setBatchParent("");
  }
  async function makeInactive(customer: (typeof customers)[number]) {
    if (!(await confirmMakeInactive((openBalanceByCustomer.get(customer.id) ?? 0) !== 0 ? [customer.name] : [], "customer"))) return;
    try {
      const problem = await clearBalance(customer);
      if (problem) return toast({ variant: "error", title: "Could not make inactive", description: problem });
      await updateCustomer(customer.id, { status: "ARCHIVED" });
      toast({ variant: "success", title: "Customer made inactive" });
    } catch (err) {
      toast({ variant: "error", title: "Could not make inactive", description: err instanceof Error ? err.message : undefined });
    }
  }

  // Errors are thrown so the panel can show them; it closes only when saving worked.
  async function savePanel(body: CreateCustomerInput | UpdateCustomerInput) {
    if (panel === "new") {
      await addCustomerRecord(body as CreateCustomerInput);
      toast({ variant: "success", title: "Customer added" });
    } else if (panel) {
      if (Object.keys(body).length > 0) await updateCustomer(panel.id, body as UpdateCustomerInput);
      toast({ variant: "success", title: "Customer updated" });
    }
    setPanel(null);
    setCopiedValues(undefined);
  }

  async function handleSaveInvoice(input: CreateInvoiceInput) {
    try {
      await addInvoice(input);
      setInvoiceDrawerFor(null);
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
      <PageBreadcrumb section="Sales &amp; Get Paid" title="Customers" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={PAGE_TITLE_CLASS}>Customers</h1>
        </div>
        <div className="relative" ref={newCustomerMenuRef}>
          <div className="flex overflow-hidden rounded-md">
            <Button variant="primary" className="rounded-r-none" onClick={() => setPanel("new")}>
              New customer
            </Button>
            <Button variant="primary" className="rounded-l-none border-l border-l-white/20 px-2" aria-label="More new-customer options" onClick={() => setNewCustomerMenuOpen((v) => !v)}>
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          {newCustomerMenuOpen ? (
            <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setNewCustomerMenuOpen(false);
                  setShowImportModal(true);
                }}
                className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
              >
                Import customers
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mb-2 rounded bg-[var(--color-container-background-accent)] px-2 py-1">
        {summaryOpen ? (
          <div className="grid grid-cols-2 gap-x-px sm:grid-cols-4">
            {[
              { label: `${estimatesOpen.length} estimates`, value: estimatesOpenTotal, bar: "bg-cyan-400" },
              { label: `${overdueInvoices.length} overdue invoices`, value: overdueTotal, bar: "bg-orange-400" },
              { label: `${openInvoices.length} open invoices and credits`, value: openTotal, bar: "bg-[var(--color-icon-secondary)]" },
              { label: `${recentlyPaid.length} recently paid`, value: recentlyPaidTotal, bar: "bg-[var(--color-positive)]" }
            ].map((tile) => (
              <div key={tile.label} className="px-1 py-3">
                <p className="text-xl font-semibold text-[var(--color-text-global)]">{formatMoney(tile.value)}</p>
                <p className="text-xs text-[var(--color-text-primary)]">{tile.label}</p>
                <div className={`mt-4 h-3 ${tile.bar}`} />
              </div>
            ))}
          </div>
        ) : null}
        <div className="flex justify-end">
          <IconButton icon={summaryOpen ? ChevronUp : ChevronDown} label={summaryOpen ? "Collapse summary" : "Expand summary"} size="sm" onClick={() => setSummaryOpen((v) => !v)} />
        </div>
      </div>
      <button type="button" onClick={() => setBatchOpen(true)} className="mb-4 text-base text-[var(--color-negative)] hover:underline">
        Batch Edit Customers
      </button>

      <UnlistedPayeesBanner />

      {panel ? (
        <CustomerEditDrawer
          key={panel === "new" ? "new" : panel.id}
          customer={panel === "new" ? undefined : panel}
          openingBalanceLocked={panel !== "new" && openingBalanceLocked(panel, (openBalanceByCustomer.get(panel.id) ?? 0) !== 0 || invoices.some((i) => i.customerId === panel.id))}
          customers={customers}
          initialValues={panel === "new" ? copiedValues : undefined}
          onSave={savePanel}
          onClose={() => {
            setPanel(null);
            setCopiedValues(undefined);
          }}
        />
      ) : null}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
          <InputField placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="secondary" disabled={lastClickId === null || !visibleCustomers.some((c) => c.id === lastClickId)} title={lastClickId === null ? "Open a customer first" : undefined} onClick={jumpToLastClick}>
            Jump to Last Click
          </Button>
          <IconButton icon={Printer} label="Print" size="sm" disabled={visibleCustomers.length === 0} onClick={() => activeCompany && printHtml(listPrintHtml(listData(), activeCompany.name))} />
          <IconButton icon={Share} label="Export" size="sm" disabled={visibleCustomers.length === 0} onClick={() => downloadCsv(listData(), "customers")} />
          <div className="relative" ref={settingsRef}>
            <button type="button" onClick={() => setSettingsOpen((v) => !v)} aria-expanded={settingsOpen} className="flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Customize
            </button>
            {settingsOpen ? (
              <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Columns</p>
                <div className="mb-4 flex flex-col gap-2">
                  {(Object.keys(COLUMN_LABELS) as ColumnId[]).map((id) => (
                    <Checkbox key={id} label={COLUMN_LABELS[id]} checked={listSettings.columns.includes(id)} onChange={(e) => toggleColumn(id, e.target.checked)} />
                  ))}
                </div>
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Other</p>
                <Checkbox label="Include inactive" checked={listSettings.includeInactive} onChange={(e) => setListSettings((c) => ({ ...c, includeInactive: e.target.checked }))} />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 text-sm text-[var(--color-text-global)]">
          <span className="font-medium">{selected.size} selected</span>
          <Button size="sm" variant="secondary" onClick={() => void setSelectedActive(false)}>
            Make inactive
          </Button>
          <Button size="sm" variant="secondary" disabled={selected.size < 2} title={selected.size < 2 ? "Tick two or more customers" : undefined} onClick={() => setMergeOpen(true)}>
            Merge
          </Button>
          {listSettings.includeInactive ? (
            <Button size="sm" variant="secondary" onClick={() => void setSelectedActive(true)}>
              Make active
            </Button>
          ) : null}
          <button type="button" onClick={() => setSelected(new Set())} className="text-[var(--color-link-action)] hover:underline">
            Clear
          </button>
        </div>
      ) : null}

      <div className="tw-override overflow-auto rounded-lg border border-[var(--color-divider-tertiary)]">
        <table className="w-full min-w-[800px] border-collapse text-sm">
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className="w-10 px-2 pb-[5px] pt-2 text-left align-middle">
                <input
                  type="checkbox"
                  className="qbo-checkbox"
                  aria-label="Select all customers"
                  disabled={visibleCustomers.length === 0}
                  checked={visibleCustomers.length > 0 && visibleCustomers.every((c) => selected.has(c.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(visibleCustomers.map((c) => c.id)) : new Set())}
                />
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                <button type="button" onClick={() => toggleSort("name")} className="flex items-center gap-1 hover:text-[var(--color-text-global)]">
                  Name {sortKey === "name" ? (sortDir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : null}
                </button>
              </th>
              {listSettings.columns.includes("companyName") ? (
                <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                  <button type="button" onClick={() => toggleSort("companyName")} className="flex items-center gap-1 hover:text-[var(--color-text-global)]">
                    Company name {sortKey === "companyName" ? (sortDir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : null}
                  </button>
                </th>
              ) : null}
              {listSettings.columns.includes("address") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Address</th> : null}
              {listSettings.columns.includes("phone") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Phone</th> : null}
              {listSettings.columns.includes("email") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Email</th> : null}
              {listSettings.columns.includes("attachments") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Attachments</th> : null}
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">
                <button type="button" onClick={() => toggleSort("openBalance")} className="ml-auto flex items-center gap-1 hover:text-[var(--color-text-global)]">
                  Open balance {sortKey === "openBalance" ? (sortDir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : null}
                </button>
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {visibleCustomers.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-16 text-center">
                  <p className="text-lg font-semibold text-[var(--color-text-global)]">No customers found</p>
                  <p className="mt-1 text-sm text-[var(--color-text-disabled)]">Click &quot;New customer&quot; to add one.</p>
                </td>
              </tr>
            ) : (
              pageRows.map((customer) => (
                <tr
                  key={customer.id}
                  id={`customer-row-${customer.id}`}
                  onClickCapture={() => { window.sessionStorage.setItem(LAST_CLICK_KEY, customer.id); setLastClickId(customer.id); }}
                  onClick={(event) => {
                    // Anywhere on the row opens the customer, except the checkbox, links, buttons and menus in it.
                    if ((event.target as HTMLElement).closest("a, button, input, label, select, textarea, [role='menu'], [role='menuitem']")) return;
                    router.push(`/customerdetail?nameId=${encodeURIComponent(customer.id)}`);
                  }}
                  className={`h-[57px] cursor-pointer border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)] ${flashId === customer.id ? "bg-[var(--color-container-background-accent)]" : ""}`}
                >
                  <td className="p-2 align-top">
                    <input type="checkbox" className="qbo-checkbox" aria-label={`Select ${customer.name}`} checked={selected.has(customer.id)} onMouseDown={keepShiftClick} onChange={(e) => tickRow(customer.id, e.target.checked, e)} />
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px]">
                    <Link href={`/customerdetail?nameId=${encodeURIComponent(customer.id)}`} className="font-medium text-[var(--color-text-global)] hover:underline">
                      {customer.name}
                    </Link>
                  </td>
                  {listSettings.columns.includes("companyName") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{customer.companyName || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("address") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{customer.address || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("phone") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{customer.phone || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("email") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{customer.email || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("attachments") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-disabled)]">--</td>
                  ) : null}
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right text-[13px] text-[var(--color-text-global)]">
                    {formatMoney(openBalanceByCustomer.get(customer.id) ?? 0)}
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right text-[13px]">
                    <span className="inline-flex items-center gap-2">
                      <button type="button" onClick={() => setInvoiceDrawerFor(customer.id)} className="font-medium text-[var(--color-link-action)] hover:underline">
                        Create invoice
                      </button>
                      <DropdownMenu
                        trigger={(props) => (
                          <button type="button" {...props} aria-label={`More actions for ${customer.name}`} className="border-l border-[var(--color-divider-tertiary)] pl-2 text-[var(--color-link-action)]">
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        items={[
                          { label: "Receive payment", onSelect: () => router.push("/recvpayment") },
                          { label: "Create sales receipt", onSelect: () => router.push("/salesreceipt") },
                          { label: "Edit", onSelect: () => setPanel(customer) },
                          { label: "Make inactive", disabled: customer.status !== "ACTIVE", onSelect: () => void makeInactive(customer) }
                        ]}
                      />
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-2 flex items-center justify-end gap-3 text-sm text-[var(--color-text-primary)]">
        <span>{visibleCustomers.length === 0 ? "0 of 0 items" : `${pageStart} - ${pageEnd} of ${visibleCustomers.length} items`}</span>
        <IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} />
        <span>Page</span>
        <span className="flex h-7 w-8 items-center justify-center rounded border border-[var(--color-divider-tertiary)]">{currentPage}</span>
        <span>of {totalPages}</span>
        <IconButton icon={ChevronRight} label="Next page" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} />
      </div>

      <Modal open={batchOpen} onClose={() => setBatchOpen(false)} title="Batch Edit Customers" size="md">
        {selectedCustomers.length === 0 ? (
          <p className="text-sm text-[var(--color-text-primary)]">Tick the customers you want to change in the list first, then choose Batch Edit Customers.</p>
        ) : (
          <>
            <p className="mb-4 text-sm text-[var(--color-text-primary)]">
              Changes apply to the {selectedCustomers.length} selected {selectedCustomers.length === 1 ? "customer" : "customers"}. Leave a field on &quot;No change&quot; to keep it as it is.
            </p>
            <div className="mb-4">
              <Select label="Terms" value={batchTerms} onChange={setBatchTerms} options={[{ value: "", label: "No change" }, { value: "RECEIPT", label: "Due on receipt" }, { value: "NET_15", label: "Net 15" }, { value: "NET_30", label: "Net 30" }, { value: "NET_60", label: "Net 60" }]} placeholder="No change" allowCustomValue={false} menuInPortal />
            </div>
            <div className="mb-4">
              <Select label="Tax status" value={batchTax} onChange={setBatchTax} options={[{ value: "", label: "No change" }, { value: "taxable", label: "Taxable" }, { value: "exempt", label: "Tax exempt" }]} placeholder="No change" allowCustomValue={false} menuInPortal />
            </div>
            <div className="mb-4">
              <Select label="Parent customer" value={batchParent} onChange={setBatchParent} options={[{ value: "", label: "No change" }, { value: "none", label: "No parent (top-level customer)" }, ...customers.filter((c) => c.status === "ACTIVE" && !c.isSubCustomer).map((c) => ({ value: c.id, label: c.name }))]} placeholder="No change" allowCustomValue={false} menuInPortal />
            </div>
            <div className="mb-4">
              <Select
                label="Status"
                value={batchStatus}
                onChange={setBatchStatus}
                options={[
                  { value: "", label: "No change" },
                  { value: "inactive", label: "Make inactive" },
                  { value: "active", label: "Make active" }
                ]}
                placeholder="No change"
                allowCustomValue={false}
              menuInPortal
              />
            </div>
          </>
        )}
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setBatchOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={() => void applyBatchEdit()} disabled={selectedCustomers.length === 0 || batchSaving || (batchStatus === "" && !batchTerms && !batchTax && !batchParent)}>
            {batchSaving ? "Saving..." : "Apply"}
          </Button>
        </div>
      </Modal>

      {invoiceDrawerFor ? (
        <InvoiceFormDrawer
          customers={customers}
          productsServices={productsServices}
          initialCustomerId={invoiceDrawerFor}
          onAddCustomer={addCustomer}
          onSave={handleSaveInvoice}
          onClose={() => setInvoiceDrawerFor(null)}
        />
      ) : null}
      {mergeOpen ? <BatchMergeModal noun="customer" contacts={selectedCustomers} onMerge={mergeCustomer} onClose={() => setMergeOpen(false)} onDone={(n) => { setMergeOpen(false); setSelected(new Set()); toast({ variant: "success", title: `${n} ${n === 1 ? "customer" : "customers"} merged` }); }} /> : null}
      {showImportModal ? <ImportCustomersModal onClose={() => setShowImportModal(false)} onCreateCustomer={addCustomerRecord} /> : null}
    </>
  );
}
