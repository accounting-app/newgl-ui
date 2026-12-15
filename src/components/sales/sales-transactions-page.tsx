"use client";

import type { CreateInvoiceInput } from "@/lib/services/invoices-service";
import { useRouter } from "next/navigation";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { formatUsDate } from "@/shared/utils/date";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { FULL_FORM_PATHS } from "@/lib/accounting/full-form-paths";
import { SALES_KIND_LABEL, salesRows, type SalesKind } from "@/lib/sales/sales-transactions";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Transaction } from "@/modules/accounting/domain/models";
import { localTodayIso } from "@/shared/utils/date";
import { InvoiceFormDrawer } from "@/components/sales/invoice-form-drawer";
import { useSalesData } from "@/components/sales/use-sales-data";

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const TD = "border-l border-l-dotted border-l-[var(--color-divider-tertiary)] p-2 align-top text-[13px] text-[var(--color-text-primary)]";

// The combined sales ledger -- every invoice, sales receipt, payment, credit and refund in one list,
// mirroring how Expense Transactions is the combined view over Bills.
// Shows the reference's first-run hero until there's at least one of them.
export function SalesTransactionsPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { customers, productsServices, invoices, addInvoice, addCustomer } = useSalesData();
  const router = useRouter();
  const [showInvoiceDrawer, setShowInvoiceDrawer] = useState(false);

  const customerNameById = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [kind, setKind] = useState<SalesKind | "">("");
  useEffect(() => {
    services.transactionService.listTransactions().then(setTransactions).catch(() => {
      setTransactions([]);
      toast({ variant: "error", title: "Sales receipts, payments and refunds couldn't be loaded" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services, activeCompany?.name]);
  const rows = useMemo(() => salesRows(invoices, transactions ?? [], customerNameById, localTodayIso()), [invoices, transactions, customerNameById]);
  const shown = kind ? rows.filter((row) => row.kind === kind) : rows;

  async function handleSaveInvoice(input: CreateInvoiceInput) {
    try {
      await addInvoice(input);
      setShowInvoiceDrawer(false);
      toast({ variant: "success", title: "Invoice created" });
    } catch (err) {
      toast({ variant: "error", title: "Could not create this invoice", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (!activeCompany || transactions === null) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  if (rows.length === 0) {
    return (
      <>
        <div className="flex flex-col gap-8 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="text-4xl font-semibold leading-tight text-[var(--color-text-global)]">Create and send invoices — then get paid</h2>
            <ul className="mt-5 flex flex-col gap-2 text-sm text-[var(--color-text-primary)]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
                Track every invoice you send in one place
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
                Keep customer and item details on hand for next time
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-positive)]" />
                See at a glance what&apos;s unpaid and what&apos;s been paid
              </li>
            </ul>
            <div className="mt-6">
              <Button variant="primary" onClick={() => router.push("/invoice")}>Create an invoice</Button>
            </div>
          </div>
          <FileText className="hidden h-28 w-28 shrink-0 text-[var(--color-positive)] lg:block" aria-hidden="true" />
        </div>

        <div className="mt-8 border-t border-[var(--color-divider-tertiary)] pt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">Tips &amp; resources</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            <li>
              <button type="button" onClick={() => router.push("/invoice")} className="text-[var(--color-link-action)] hover:underline">
                Create and send invoices
              </button>
            </li>
            <li>
              <a href="/recvpayment" className="text-[var(--color-link-action)] hover:underline">
                Record a customer payment
              </a>
            </li>
          </ul>
        </div>

        {showInvoiceDrawer ? (
          <InvoiceFormDrawer customers={customers} productsServices={productsServices} onAddCustomer={addCustomer} onSave={handleSaveInvoice} onClose={() => setShowInvoiceDrawer(false)} />
        ) : null}
      </>
    );
  }

  return (
    <>
      <PageBreadcrumb section="Sales &amp; Get Paid" title="Sales transactions" />
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Sales transactions</h1>
        <Button variant="primary" onClick={() => router.push("/invoice")}>Create an invoice</Button>
      </div>

      <label className="mb-3 flex w-fit items-center gap-2 text-sm text-[var(--color-text-primary)]">
        Type
        <select value={kind} onChange={(event) => setKind(event.target.value as SalesKind | "")} className="h-8 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2">
          <option value="">All transactions</option>
          {(Object.keys(SALES_KIND_LABEL) as SalesKind[]).map((id) => <option key={id} value={id}>{SALES_KIND_LABEL[id]}</option>)}
        </select>
      </label>

      <div className="tw-override overflow-auto rounded-lg border border-[var(--color-divider-tertiary)]">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="header-table text-left uppercase tracking-wide">
            <tr>
              <th className="px-2 pb-[5px] pt-2 text-left align-middle">Date</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Type</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">No.</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Customer</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Amount</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-left align-middle">Status</th>
              <th className="border-l-custom px-2 pb-[5px] pt-2 text-right align-middle">Action</th>
            </tr>
          </thead>
          <tbody className="content-table">
            {shown.length === 0 ? <tr><td colSpan={7} className="py-10 text-center text-[var(--color-text-primary)]">Nothing of this type yet.</td></tr> : null}
            {shown.map((row) => {
              const path = row.transactionId ? FULL_FORM_PATHS[row.kind as Transaction["type"]] : "/all-apps/sales-get-paid/invoices";
              return (
                <tr key={row.id} className="border-t border-[var(--color-divider-tertiary)] hover:bg-[var(--color-table-row-hover)]">
                  <td className="p-2 align-top text-[13px] text-[var(--color-text-primary)]">{formatUsDate(row.date)}</td>
                  <td className={TD}>{SALES_KIND_LABEL[row.kind]}</td>
                  <td className={TD}>{row.number || "--"}</td>
                  <td className={`${TD} font-medium !text-[var(--color-text-global)]`}>{row.customer || "--"}</td>
                  <td className={`${TD} text-right`}>{formatMoney(row.amount)}</td>
                  <td className={TD}>{row.status}</td>
                  <td className={`${TD} text-right`}>
                    <Link href={row.transactionId ? `${path}?txnId=${encodeURIComponent(row.transactionId)}` : (path as string)} className="font-medium text-[var(--color-link-action)] hover:underline">
                      {row.transactionId ? "View/Edit" : "Open invoices"}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showInvoiceDrawer ? (
        <InvoiceFormDrawer customers={customers} productsServices={productsServices} onAddCustomer={addCustomer} onSave={handleSaveInvoice} onClose={() => setShowInvoiceDrawer(false)} />
      ) : null}
    </>
  );
}
