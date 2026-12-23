"use client";

import { useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { listCustomers } from "@/lib/services/customers-service";
import { listVendors } from "@/lib/services/vendors-service";
import { listProductsServices } from "@/lib/services/products-services-service";

// RIGHTTOOL #237 Backup & Restore (Early Alpha)
/** RightTool's Backup: one file with the company's chart of accounts, transactions, customers, vendors and items. */
export function BackupPage() {
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const s = getServiceContainer();
      const [accounts, transactions, customers, vendors, items] = await Promise.all([s.accountService.listAccounts(), s.transactionService.listTransactions(), listCustomers(), listVendors(), listProductsServices()]);
      const body = JSON.stringify({ company: activeCompany?.name ?? "", exportedAt: new Date().toISOString(), counts: { accounts: accounts.length, transactions: transactions.length, customers: customers.length, vendors: vendors.length, items: items.length }, accounts, transactions, customers, vendors, items }, null, 2);
      const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = `backup-${(activeCompany?.name ?? "company").replace(/[^a-z0-9]+/gi, "-")}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      toast({ variant: "success", title: "Backup downloaded", description: `${transactions.length} transactions, ${customers.length} customers, ${vendors.length} vendors` });
    } catch (err) {
      toast({ variant: "error", title: "Could not make the backup", description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="max-w-2xl px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-1`}>Backup</h1>
      <p className="mb-5 text-sm text-[var(--color-text-primary)]">Downloads one file with this company&apos;s chart of accounts, every transaction, customers, vendors and products and services. Keep it somewhere safe. Restoring from a backup file isn&apos;t offered, because putting entries back into a live ledger could duplicate them.</p>
      <Button variant="primary" disabled={busy} onClick={() => void run()}>{busy ? "Preparing..." : "Download backup"}</Button>
    </div>
  );
}
