"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { FeedbackButton } from "@/components/layout/support-buttons";
import { externalServices } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { OrderChecksLink } from "@/components/accounting/order-checks-link";
import { UnlistedPayeesBanner } from "@/components/shared/unlisted-payees-banner";
import { localTodayIso } from "@/shared/utils/date";
import { copiedContactValues, takeCopiedContact } from "@/lib/contacts/copy-contact";
import type { VendorForm } from "@/lib/vendors/vendor-form";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MessageSquarePlus, Printer, Search, Share, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Modal } from "@/components/ui/modal";
import { BatchMergeModal } from "@/components/accounting/batch-merge-modal";
import { downloadCsv, listPrintHtml, type ListData } from "@/lib/export/list-export";
import { printHtml } from "@/lib/print/transaction-print";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { useVendors } from "@/lib/hooks/use-vendors";
import { openingBalanceLocked } from "@/lib/contacts/opening-balance-lock";
import { balanceFor } from "@/lib/accounting/vendor-balance";
import { maskedAccount } from "@/lib/contacts/ach-info";
import { useBills } from "@/lib/hooks/use-bills";
import { usePayableBalances } from "@/lib/hooks/use-payable-balances";
import { confirmMakeInactive } from "@/lib/vendors/make-inactive";
import { clearVendorBalance } from "@/lib/vendors/inactive-adjustment";
import { VendorEditDrawer } from "@/components/accounting/vendor-edit-drawer";
import type { CreateVendorInput, UpdateVendorInput, Vendor } from "@/lib/services/vendors-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";
import { MoneyTile } from "@/components/shared/money-tile";
import { ImportVendorsModal } from "@/components/expenses-bills/import-vendors-modal";
import { useUrlState } from "@/lib/url-state";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type ColumnId = "companyName" | "address" | "phone" | "email" | "tracking1099" | "attachments" | "billPayAch";
const DEFAULT_COLUMNS: ColumnId[] = ["companyName", "phone", "email", "tracking1099", "billPayAch"];

type SortKey = "name" | "companyName" | "openBalance";
type SortDir = "asc" | "desc";

const PAGE_SIZE_OPTIONS = [50, 75, 100, 150, 300];

// Phase 1.5, Steps 1 + 3: real persistence for both Vendors and Bills --
// see newgl-specs/plans/qbo-free-features/QBO_FREE_FEATURES_PLAN.md,
// @/lib/hooks/use-vendors, and @/lib/hooks/use-bills.
export function VendorsPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const router = useRouter();
  const services = useMemo(() => getServiceContainer(), []);
  const { items: vendors, hydrated, add, update, merge: mergeVendor } = useVendors();
  const { items: bills } = useBills();

  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  const expenseAccountOptions = useMemo(
    () => accounts.filter((a) => a.category === "EXPENSE" || a.category === "OTHER_EXPENSE").map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );

  // What you owe each vendor, from the ledger's Accounts Payable entries (like QuickBooks): a bill
  // payment with no bill shows as a negative balance. The tiles above still count open bills.
  const { balances } = usePayableBalances();
  const openBalanceByVendor = useMemo(() => new Map(vendors.map((v) => [v.id, balanceFor(balances, v.name)])), [vendors, balances]);
  const paidLast30Days = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return bills.filter((b) => b.status === "PAID" && new Date(b.createdAt).getTime() >= cutoff);
  }, [bills]);
  const openBills = useMemo(() => bills.filter((b) => b.status === "OPEN"), [bills]);
  const overdueBills = useMemo(() => {
    const today = localTodayIso();
    return bills.filter((b) => b.status === "OPEN" && b.dueDate < today);
  }, [bills]);
  const overdueTotal = useMemo(() => overdueBills.reduce((sum, b) => sum + b.openBalance, 0), [overdueBills]);
  const openTotal = useMemo(() => openBills.reduce((sum, b) => sum + b.openBalance, 0), [openBills]);
  const paidTotal = useMemo(() => paidLast30Days.reduce((sum, b) => sum + b.amount, 0), [paidLast30Days]);

  const [summaryOpen, setSummaryOpen] = useState(true);
  const [paymentInfoEmail, setPaymentInfoEmail] = useState<SendEmailRequest | null>(null);
  // Opens the email dialog with a ready message asking the vendor how they want to be paid; nothing is sent until Send is pressed.
  function askForPaymentInfo(vendor: Vendor) {
    const company = activeCompany?.label || activeCompany?.name || "us";
    setPaymentInfoEmail({
      kind: "OTHER",
      relatedId: vendor.id,
      to: vendor.email ?? "",
      subject: `Payment details for ${company}`,
      message: `Hi ${vendor.name},\n\nSo we can pay you, please reply with your preferred payment method and details (bank name, routing and account number for a transfer, or the name and address for a check), and a completed Form W-9 if we do not have one yet.\n\nThank you,\n${company}`,
      summary: `Request for payment info from ${vendor.name}`
    });
  }
  const [search, setSearch] = useUrlState("q", "");
  // The Add / Edit vendor panel: a vendor to edit, "new" to add one, or null when closed.
  const [panel, setPanel] = useState<Vendor | "new" | null>(null);
  // Fields carried over from a customer ("Copy Info To Vendor") for the New vendor panel.
  const [copiedValues, setCopiedValues] = useState<Partial<VendorForm> | undefined>(undefined);

  const [newVendorMenuOpen, setNewVendorMenuOpen] = useState(false);
  const newVendorMenuRef = useRef<HTMLDivElement>(null);
  const [payVendorsMenuOpen, setPayVendorsMenuOpen] = useState(false);
  const payVendorsMenuRef = useRef<HTMLDivElement>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (newVendorMenuRef.current && !newVendorMenuRef.current.contains(event.target as Node)) setNewVendorMenuOpen(false);
      if (payVendorsMenuRef.current && !payVendorsMenuRef.current.contains(event.target as Node)) setPayVendorsMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function startAdd() {
    setPanel("new");
    setNewVendorMenuOpen(false);
  }

  // "Add vendor" on the Expenses overview opens the New vendor panel straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      const copied = params.get("copy") === "1" ? takeCopiedContact() : null;
      if (copied) setCopiedValues(copiedContactValues(copied));
      setPanel("new");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  function startEdit(vendor: Vendor) {
    setPanel(vendor);
  }

  // Errors are thrown so the panel can show them; it closes only when saving worked.
  async function savePanel(body: CreateVendorInput | UpdateVendorInput) {
    if (panel === "new") {
      await add(body as CreateVendorInput);
      toast({ variant: "success", title: "Vendor added" });
    } else if (panel) {
      if (Object.keys(body).length > 0) await update(panel.id, body as UpdateVendorInput);
      toast({ variant: "success", title: "Vendor updated" });
    }
    setPanel(null);
  }

  // -- Columns / include-inactive / page size (persisted per company) --
  const settingsKey = activeCompany ? companyScopedKey(activeCompany.name, "vendors-list-settings") : "newgl:phase1:pending:vendors-list-settings";
  const [listSettings, setListSettings] = usePersistedJSON(settingsKey, { columns: DEFAULT_COLUMNS, includeInactive: false, pageSize: 50 });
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
    setListSettings((current) => ({ ...current, columns: checked ? [...current.columns, id] : current.columns.filter((c) => c !== id) }));
  }

  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [search, listSettings.includeInactive, listSettings.pageSize]);

  const visibleVendors = useMemo(() => {
    const filtered = vendors.filter(
      (v) => (listSettings.includeInactive || v.status === "ACTIVE") && (search.trim() === "" || v.name.toLowerCase().includes(search.trim().toLowerCase()))
    );
    const sorted = [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === "name") diff = a.name.localeCompare(b.name);
      else if (sortKey === "companyName") diff = (a.companyName ?? "").localeCompare(b.companyName ?? "");
      else diff = (openBalanceByVendor.get(a.id) ?? 0) - (openBalanceByVendor.get(b.id) ?? 0);
      return sortDir === "asc" ? diff : -diff;
    });
    return sorted;
  }, [vendors, search, listSettings.includeInactive, sortKey, sortDir, openBalanceByVendor]);

  const totalPages = Math.max(1, Math.ceil(visibleVendors.length / listSettings.pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = visibleVendors.length === 0 ? 0 : (currentPage - 1) * listSettings.pageSize + 1;
  const pageEnd = Math.min(currentPage * listSettings.pageSize, visibleVendors.length);
  const pageRows = visibleVendors.slice((currentPage - 1) * listSettings.pageSize, currentPage * listSettings.pageSize);

  // -- Row selection, Print, Export and batch actions --
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set()), [search, listSettings.includeInactive, page]);
  const tickRow = useRangeSelect(useMemo(() => visibleVendors.map((v) => v.id), [visibleVendors]), setSelected);
  function toggleRow(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const selectedVendors = visibleVendors.filter((v) => selected.has(v.id));
  const outputVendors = selectedVendors.length > 0 ? selectedVendors : visibleVendors;
  function listData(): ListData {
    const text = (v: (typeof visibleVendors)[number], id: ColumnId): string =>
      id === "companyName" ? v.companyName ?? "" : id === "address" ? v.address ?? "" : id === "phone" ? v.phone ?? "" : id === "email" ? v.email ?? "" : id === "tracking1099" ? (v.is1099Contractor ? "Tracked" : "") : "";
    const columns = (["companyName", "address", "phone", "email", "tracking1099"] as ColumnId[]).filter((id) => listSettings.columns.includes(id));
    const labels: Record<string, string> = { companyName: "Company name", address: "Address", phone: "Phone", email: "Email", tracking1099: "1099 tracking" };
    return {
      title: "Vendors",
      columns: ["Vendor", ...columns.map((id) => labels[id]), "Open balance"],
      rows: outputVendors.map((v) => [v.name, ...columns.map((id) => text(v, id)), formatMoney(openBalanceByVendor.get(v.id) ?? 0)])
    };
  }
  async function setSelectedActive(active: boolean) {
    const targets = selectedVendors.filter((v) => (v.status === "ACTIVE") !== active);
    if (!active && !(await confirmMakeInactive(targets.filter((v) => (openBalanceByVendor.get(v.id) ?? 0) !== 0).map((v) => v.name)))) return;
    if (targets.length === 0) {
      toast({ variant: "info", title: active ? "Those vendors are already active" : "Those vendors are already inactive" });
      return;
    }
    let done = 0;
    for (const v of targets) {
      try {
        const owed = openBalanceByVendor.get(v.id) ?? 0;
        if (!active && owed !== 0 && (await clearVendorBalance(services, accounts, v.name, owed, localTodayIso(), openBills.filter((b) => b.vendorId === v.id)))) continue;
        await update(v.id, { status: active ? "ACTIVE" : "ARCHIVED" });
        done += 1;
      } catch {
        // counted below
      }
    }
    setSelected(new Set());
    toast(
      done === targets.length
        ? { variant: "success", title: `${done} ${done === 1 ? "vendor" : "vendors"} made ${active ? "active" : "inactive"}` }
        : { variant: "error", title: `Updated ${done} of ${targets.length} vendors` }
    );
  }

  // -- Batch Edit Vendors: change one or two fields on every ticked vendor --
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchTracking, setBatchTracking] = useState("");
  const [batchCategory, setBatchCategory] = useState("");
  const [batchTerms, setBatchTerms] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  // RIGHTTOOL #213 Batch Edit Customer/Vendors
  async function applyBatchEdit() {
    const patch: { is1099Contractor?: boolean; defaultExpenseAccountId?: string; terms?: "RECEIPT" | "NET_15" | "NET_30" | "NET_60" } = {};
    if (batchTerms) patch.terms = batchTerms as "RECEIPT" | "NET_15" | "NET_30" | "NET_60";
    if (batchTracking === "track") patch.is1099Contractor = true;
    if (batchTracking === "untrack") patch.is1099Contractor = false;
    if (batchCategory) patch.defaultExpenseAccountId = batchCategory;
    if (Object.keys(patch).length === 0) return;
    setBatchSaving(true);
    let done = 0;
    for (const v of selectedVendors) {
      try {
        await update(v.id, patch);
        done += 1;
      } catch {
        // counted below
      }
    }
    setBatchSaving(false);
    setBatchOpen(false);
    setBatchTracking("");
    setBatchCategory("");
    setBatchTerms("");
    setSelected(new Set());
    toast(done === selectedVendors.length ? { variant: "success", title: `${done} ${done === 1 ? "vendor" : "vendors"} updated` } : { variant: "error", title: `Updated ${done} of ${selectedVendors.length} vendors` });
  }
  async function makeVendorInactive(vendor: Vendor) {
    if (!(await confirmMakeInactive((openBalanceByVendor.get(vendor.id) ?? 0) !== 0 ? [vendor.name] : []))) return;
    try {
      const owed = openBalanceByVendor.get(vendor.id) ?? 0;
      if (owed !== 0) {
        const problem = await clearVendorBalance(services, accounts, vendor.name, owed, localTodayIso(), openBills.filter((b) => b.vendorId === vendor.id));
        if (problem) return toast({ variant: "error", title: "Could not make this vendor inactive", description: problem });
      }
      await update(vendor.id, { status: "ARCHIVED" });
      toast({ variant: "success", title: "Vendor made inactive", description: owed !== 0 ? "An adjusting journal entry cleared the balance." : undefined });
    } catch (err) {
      toast({ variant: "error", title: "Could not make this vendor inactive", description: err instanceof Error ? err.message : undefined });
    }
  }

  function SortIcon({ column }: { column: SortKey }) {
    if (sortKey !== column) return null;
    return sortDir === "asc" ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />;
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  return (
    <>
      <PageBreadcrumb section="Expenses &amp; Pay Bills" title="Vendors" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={`flex items-baseline gap-4 ${PAGE_TITLE_CLASS}`}>
          Vendors
          <button type="button" onClick={() => setBatchOpen(true)} className="text-base font-normal text-[var(--color-negative)] hover:underline">
            Batch Edit Vendors
          </button>
        </h1>
        <div className="flex items-center gap-4">
          <FeedbackButton className="flex cursor-not-allowed items-center gap-1.5 text-sm font-medium text-[var(--color-text-disabled)]">
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            Give feedback
          </FeedbackButton>
          <Link href="/coi" className="text-sm font-medium text-[var(--color-link-action)] hover:underline">Certificates</Link>
          <div className="relative" ref={payVendorsMenuRef}>
            <div className="flex overflow-hidden rounded-md">
              <Button variant="secondary" className="rounded-r-none" disabled title="No bill-pay integration yet">
                Pay vendors
              </Button>
              <Button variant="secondary" className="rounded-l-none border-l border-l-[var(--color-divider-tertiary)] px-2" aria-label="More pay-vendors options" onClick={() => setPayVendorsMenuOpen((v) => !v)}>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {payVendorsMenuOpen ? (
              <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                <a
                  href="/all-apps/expenses-bills/1099s"
                  onClick={() => setPayVendorsMenuOpen(false)}
                  className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                >
                  Prepare 1099s
                </a>
                <OrderChecksLink className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]" disabledClassName="block w-full cursor-not-allowed px-3 py-1.5 text-left text-sm text-[var(--color-text-disabled)]" />
              </div>
            ) : null}
          </div>
          <div className="relative" ref={newVendorMenuRef}>
            <div className="flex overflow-hidden rounded-md">
              <Button variant="primary" className="rounded-r-none" onClick={startAdd}>
                New vendor
              </Button>
              <Button variant="primary" className="rounded-l-none border-l border-l-white/20 px-2" aria-label="More new-vendor options" onClick={() => setNewVendorMenuOpen((v) => !v)}>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {newVendorMenuOpen ? (
              <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setNewVendorMenuOpen(false);
                    setShowImportModal(true);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
                >
                  Import vendors
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {summaryOpen ? (
        <div className="mb-2">
          <div className="mb-1 flex justify-between px-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">
            <span>Unpaid Last 365 Days</span>
            <span>Paid</span>
          </div>
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded">
            <MoneyTile tone="warning" value={overdueTotal} label={`${overdueBills.length} overdue`} />
            <MoneyTile tone="neutral" value={openTotal} label={`${openBills.length} open bills`} />
            <MoneyTile tone="positive" value={paidTotal} label={`${paidLast30Days.length} paid last 30 days`} />
          </div>
        </div>
      ) : null}
      <div className="mb-4 flex justify-end">
        <IconButton icon={summaryOpen ? ChevronUp : ChevronDown} label={summaryOpen ? "Collapse summary" : "Expand summary"} size="sm" onClick={() => setSummaryOpen((v) => !v)} />
      </div>

      <UnlistedPayeesBanner />

      {panel ? (
        <VendorEditDrawer
          key={panel === "new" ? "new" : panel.id}
          vendor={panel === "new" ? undefined : panel}
          openingBalanceLocked={panel !== "new" && openingBalanceLocked(panel, (openBalanceByVendor.get(panel.id) ?? 0) !== 0 || bills.some((b) => b.vendorId === panel.id))}
          initialValues={panel === "new" ? copiedValues : undefined}
          expenseAccountOptions={expenseAccountOptions}
          onSave={savePanel}
          onClose={() => { setPanel(null); setCopiedValues(undefined); }}
        />
      ) : null}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
          <InputField placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <div className="flex items-center gap-1">
          <IconButton icon={Printer} label="Print" size="sm" disabled={visibleVendors.length === 0} onClick={() => printHtml(listPrintHtml(listData(), activeCompany.name))} />
          <IconButton icon={Share} label="Export" size="sm" disabled={visibleVendors.length === 0} onClick={() => downloadCsv(listData(), "vendors")} />
          <div className="relative" ref={settingsRef}>
            <button type="button" onClick={() => setSettingsOpen((v) => !v)} aria-expanded={settingsOpen} className="flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-text-global)]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Customize
            </button>
            {settingsOpen ? (
              <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-4 shadow-lg">
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Columns</p>
                <div className="mb-4 flex flex-col gap-2">
                  <Checkbox label="Company name" checked={listSettings.columns.includes("companyName")} onChange={(e) => toggleColumn("companyName", e.target.checked)} />
                  <Checkbox label="Address" checked={listSettings.columns.includes("address")} onChange={(e) => toggleColumn("address", e.target.checked)} />
                  <Checkbox label="Phone" checked={listSettings.columns.includes("phone")} onChange={(e) => toggleColumn("phone", e.target.checked)} />
                  <Checkbox label="Email" checked={listSettings.columns.includes("email")} onChange={(e) => toggleColumn("email", e.target.checked)} />
                  <Checkbox label="1099 Tracking" checked={listSettings.columns.includes("tracking1099")} onChange={(e) => toggleColumn("tracking1099", e.target.checked)} />
                  <Checkbox label="Attachments" checked={listSettings.columns.includes("attachments")} onChange={(e) => toggleColumn("attachments", e.target.checked)} />
                  <Checkbox label="Bill Pay ACH info" checked={listSettings.columns.includes("billPayAch")} onChange={(e) => toggleColumn("billPayAch", e.target.checked)} />
                </div>
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Other</p>
                <div className="mb-4">
                  <Checkbox label="Include inactive" checked={listSettings.includeInactive} onChange={(e) => setListSettings((c) => ({ ...c, includeInactive: e.target.checked }))} />
                </div>
                <p className="mb-2 text-sm font-semibold text-[var(--color-text-global)]">Page size</p>
                <div className="flex flex-col gap-1.5">
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <label key={size} className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
                      <input type="radio" name="page-size" checked={listSettings.pageSize === size} onChange={() => setListSettings((c) => ({ ...c, pageSize: size }))} />
                      {size}
                    </label>
                  ))}
                </div>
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
          <Button size="sm" variant="secondary" disabled={selected.size < 2} title={selected.size < 2 ? "Tick two or more vendors" : undefined} onClick={() => setMergeOpen(true)}>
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
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className="w-10 px-2 pb-[5px] pt-2 text-left align-middle">
                <input
                  type="checkbox"
                  className="qbo-checkbox"
                  aria-label="Select all vendors on this page"
                  disabled={pageRows.length === 0}
                  checked={pageRows.length > 0 && pageRows.every((v) => selected.has(v.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(pageRows.map((v) => v.id)) : new Set())}
                />
              </th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                <button type="button" onClick={() => toggleSort("name")} className="flex items-center gap-1 hover:text-[var(--color-text-global)]">
                  Vendor <SortIcon column="name" />
                </button>
              </th>
              {listSettings.columns.includes("companyName") ? (
                <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">
                  <button type="button" onClick={() => toggleSort("companyName")} className="flex items-center gap-1 hover:text-[var(--color-text-global)]">
                    Company name <SortIcon column="companyName" />
                  </button>
                </th>
              ) : null}
              {listSettings.columns.includes("address") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Address</th> : null}
              {listSettings.columns.includes("phone") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Phone</th> : null}
              {listSettings.columns.includes("email") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Email</th> : null}
              {listSettings.columns.includes("tracking1099") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">1099 tracking</th> : null}
              {listSettings.columns.includes("attachments") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Attachments</th> : null}
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">
                <button type="button" onClick={() => toggleSort("openBalance")} className="ml-auto flex items-center gap-1 hover:text-[var(--color-text-global)]">
                  Open balance <SortIcon column="openBalance" />
                </button>
              </th>
              {listSettings.columns.includes("billPayAch") ? <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Bill pay ACH info</th> : null}
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {!hydrated ? (
              <tr>
                <td colSpan={10} className="px-3 py-10 text-center text-sm text-[var(--color-text-primary)]">
                  Loading…
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-3 py-16 text-center">
                  <p className="text-lg font-semibold text-[var(--color-text-global)]">No vendors found</p>
                  <p className="mt-1 text-sm text-[var(--color-text-disabled)]">Click &quot;New vendor&quot; to add one.</p>
                </td>
              </tr>
            ) : (
              pageRows.map((vendor) => (
                <tr
                  key={vendor.id}
                  onClick={(event) => {
                    // Anywhere on the row opens the vendor, except the checkbox, links, buttons and menus in it.
                    if ((event.target as HTMLElement).closest("a, button, input, label, select, textarea, [role='menu'], [role='menuitem']")) return;
                    router.push(`/vendordetail?nameId=${encodeURIComponent(vendor.id)}`);
                  }}
                  className="cursor-pointer border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]"
                >
                  <td className="p-2 align-top">
                    <input type="checkbox" className="qbo-checkbox" aria-label={`Select ${vendor.name}`} checked={selected.has(vendor.id)} onMouseDown={keepShiftClick} onChange={(e) => tickRow(vendor.id, e.target.checked, e)} />
                  </td>
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px]">
                    <Link href={`/vendordetail?nameId=${encodeURIComponent(vendor.id)}`} className="font-medium text-[var(--color-text-global)] hover:underline">
                      {vendor.name}
                    </Link>
                  </td>
                  {listSettings.columns.includes("companyName") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{vendor.companyName || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("address") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">--</td>
                  ) : null}
                  {listSettings.columns.includes("phone") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{vendor.phone || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("email") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]">{vendor.email || "--"}</td>
                  ) : null}
                  {listSettings.columns.includes("tracking1099") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px]">
                      {vendor.is1099Contractor ? (
                        <Badge variant="info" size="sm">
                          Tracked
                        </Badge>
                      ) : (
                        <span className="text-[var(--color-text-disabled)]">--</span>
                      )}
                    </td>
                  ) : null}
                  {listSettings.columns.includes("attachments") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-disabled)]">--</td>
                  ) : null}
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right text-[13px] text-[var(--color-text-global)]">
                    {formatMoney(openBalanceByVendor.get(vendor.id) ?? 0)}
                  </td>
                  {listSettings.columns.includes("billPayAch") ? (
                    <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px]">
                      {vendor.achAccountLast4 ? (
                        <p className="text-[var(--color-text-global)]">On file {maskedAccount(vendor.achAccountLast4)}</p>
                      ) : (
                        <p className="text-[var(--color-text-disabled)]">Missing</p>
                      )}
                      <Link href={`/vendordetail?nameId=${encodeURIComponent(vendor.id)}&edit=ach`} className="text-[var(--color-link-action)] hover:underline">
                        {vendor.achAccountLast4 ? "Edit payment info" : "Add payment info"}
                      </Link>
                    </td>
                  ) : null}
                  <td className="border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-right text-[13px]">
                    <span className="inline-flex items-center gap-2">
                      <Link href={`/all-apps/expenses-bills/bills?new=1&vendor=${encodeURIComponent(vendor.id)}`} className="font-medium text-[var(--color-link-action)] hover:underline">
                        Create bill
                      </Link>
                      <DropdownMenu
                        trigger={(props) => (
                          <button type="button" {...props} aria-label={`More actions for ${vendor.name}`} className="border-l border-[var(--color-divider-tertiary)] pl-2 text-[var(--color-link-action)]">
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        items={[
                          { label: "Create expense", onSelect: () => router.push("/expense") },
                          { label: "Write check", onSelect: () => router.push("/check") },
                          { label: "Edit", onSelect: () => startEdit(vendor) },
                          { label: "Make inactive", disabled: vendor.status !== "ACTIVE", onSelect: () => void makeVendorInactive(vendor) },
                          { label: externalServices.email ? "Ask for payment info" : "Ask for payment info (email isn't switched on yet)", disabled: !externalServices.email, onSelect: () => askForPaymentInfo(vendor) }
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

      <p className="mt-4 text-center text-xs text-[var(--color-icon-secondary)]">Vendor bill-pay isn&apos;t connected yet.</p>

      <div className="mt-2 flex items-center justify-end gap-3 text-sm text-[var(--color-text-primary)]">
        <span>{visibleVendors.length === 0 ? "0-0 of 0" : `${pageStart}-${pageEnd} of ${visibleVendors.length}`}</span>
        <IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} />
        <span className="flex h-7 w-8 items-center justify-center rounded border border-[var(--color-divider-tertiary)]">{currentPage}</span>
        <IconButton icon={ChevronRight} label="Next page" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} />
      </div>

      <Modal open={batchOpen} onClose={() => setBatchOpen(false)} title="Batch Edit Vendors" size="md">
        {selectedVendors.length === 0 ? (
          <p className="text-sm text-[var(--color-text-primary)]">Tick the vendors you want to change in the list first, then choose Batch Edit Vendors.</p>
        ) : (
          <>
            <p className="mb-4 text-sm text-[var(--color-text-primary)]">
              Changes apply to the {selectedVendors.length} selected {selectedVendors.length === 1 ? "vendor" : "vendors"}. Leave a field on "No change" to keep it as it is.
            </p>
            <div className="mb-4">
              <Select
                label="1099 tracking"
                value={batchTracking}
                onChange={setBatchTracking}
                options={[
                  { value: "", label: "No change" },
                  { value: "track", label: "Track payments for 1099" },
                  { value: "untrack", label: "Don't track for 1099" }
                ]}
                placeholder="No change"
                allowCustomValue={false}
              menuInPortal
              />
            </div>
            <div className="mb-4">
              <Select label="Terms" value={batchTerms} onChange={setBatchTerms} options={[{ value: "", label: "No change" }, { value: "RECEIPT", label: "Due on receipt" }, { value: "NET_15", label: "Net 15" }, { value: "NET_30", label: "Net 30" }, { value: "NET_60", label: "Net 60" }]} placeholder="No change" allowCustomValue={false} menuInPortal />
            </div>
            <div className="mb-4">
              <Select label="Default expense category" value={batchCategory} onChange={setBatchCategory} options={[{ value: "", label: "No change" }, ...expenseAccountOptions]} placeholder="No change" allowCustomValue={false} menuInPortal />
            </div>
          </>
        )}
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setBatchOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void applyBatchEdit()} disabled={selectedVendors.length === 0 || batchSaving || (batchTracking === "" && batchCategory === "" && !batchTerms)}>
            {batchSaving ? "Saving..." : "Apply"}
          </Button>
        </div>
      </Modal>

      {mergeOpen ? <BatchMergeModal noun="vendor" contacts={selectedVendors} onMerge={mergeVendor} onClose={() => setMergeOpen(false)} onDone={(n) => { setMergeOpen(false); setSelected(new Set()); toast({ variant: "success", title: `${n} ${n === 1 ? "vendor" : "vendors"} merged` }); }} /> : null}
      {showImportModal ? <ImportVendorsModal onClose={() => setShowImportModal(false)} onCreateVendor={add} /> : null}
      <SendEmailDialog request={paymentInfoEmail} onClose={() => setPaymentInfoEmail(null)} />
    </>
  );
}
