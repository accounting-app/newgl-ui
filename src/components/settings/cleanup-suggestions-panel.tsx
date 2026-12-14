"use client";

import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast/toast-context";
import { cleanupSuggestions } from "@/lib/accounting/cleanup-suggestions";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

const shown = (name: string) => name.split(":").join(" : ");

/** Suggestions above the edit view of a cleanup. Nothing changes until a button is pressed. */
export function CleanupSuggestionsPanel({ accounts, onReload, onLog }: { accounts: Account[]; onReload: () => Promise<void>; onLog: (description: string) => void }) {
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  // Closed to start with: a new company's untouched accounts make a long list.
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    services.transactionService.listTransactions().then(setTransactions).catch(() => toast({ variant: "error", title: "Could not load cleanup suggestions" }));
  }, [services, toast]);

  const suggestions = transactions ? cleanupSuggestions(accounts, transactions) : [];
  if (suggestions.length === 0) return null;

  async function makeInactive(account: Account) {
    setBusyId(account.id);
    try {
      await services.accountService.updateAccount(account.id, { status: "ARCHIVED" });
      onLog(`Made "${account.name}" inactive`);
      await onReload();
    } catch (err) {
      toast({ variant: "error", title: "Could not update this account", description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Cleanup suggestions" className="mb-4 rounded-lg border border-[var(--color-divider-tertiary)] p-4 text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="font-semibold text-[var(--color-text-global)]">
        Suggestions ({suggestions.length}) {open ? "▾" : "▸"}
      </button>
      {open ? (
        <ul className="mt-2 max-h-64 divide-y divide-[var(--color-divider-tertiary)] overflow-y-auto">
          {suggestions.map((s) => (
            <li key={`${s.kind}-${s.accounts[0]!.id}`} className="flex flex-wrap items-center justify-between gap-3 py-2">
              {s.kind === "duplicate" ? (
                <span>Same name, check whether both are needed: {s.accounts.map((a) => shown(a.name)).join(", ")}</span>
              ) : (
                <>
                  <span>Never used, zero balance: {shown(s.accounts[0]!.name)}</span>
                  <button type="button" disabled={busyId !== null} onClick={() => void makeInactive(s.accounts[0]!)} className="font-medium text-[var(--color-link-action)] hover:underline disabled:opacity-50">Make inactive</button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
