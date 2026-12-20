"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

type Option = { value: string; label: string };

/** QuickBooks' "Batch Change Accounts" as our right-hand side panel: a sales and a purchases account, applied to every selected item. */
export function BatchAccountsPanel({ count, incomeOptions, expenseOptions, onClose, onRun }: {
  count: number;
  incomeOptions: Option[];
  expenseOptions: Option[];
  onClose: () => void;
  onRun: (accounts: { incomeAccountId: string; expenseAccountId: string }, onProgress: (done: number) => void) => Promise<void>;
}) {
  const [income, setIncome] = useState("");
  const [expense, setExpense] = useState("");
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState("");

  async function run() {
    setRunning(true);
    setError("");
    try {
      await onRun({ incomeAccountId: income, expenseAccountId: expense }, setDone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the accounts.");
      setRunning(false);
    }
  }

  // Posted transactions can't be rewritten in the ledger, so "Change Historical" is shown but off.
  const historical = (id: string) => (
    <label className="flex items-center gap-2 text-base text-[var(--color-text-secondary)]" title="Posted transactions keep the accounts they were recorded with.">
      <input id={id} type="checkbox" disabled className="h-5 w-5" />
      Change historical
    </label>
  );

  return (
    <div className="fixed inset-0 z-[60] flex">
      <button type="button" aria-label="Close" onClick={onClose} className="h-full flex-1 bg-black/40" />
      <aside className="flex h-screen w-[1160px] max-w-full flex-col bg-[var(--color-container-background-primary)] text-[var(--color-text-primary)] shadow-2xl">
        <header className="relative flex items-center justify-center px-6 py-5">
          <h2 className="text-xl text-[var(--color-text-global)]">Batch change accounts</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-global)]"><X className="h-6 w-6" aria-hidden="true" /></button>
        </header>
        <div className="flex-1 space-y-8 px-6 pt-4">
          <p className="text-base">Change the accounts on {count} selected item{count === 1 ? "" : "s"}. Leave a field empty to keep what each item has.</p>
          <div>
            <div className="mb-2 flex items-center justify-between"><span className="text-lg text-[var(--color-text-global)]">Sales account</span>{historical("hist-sales")}</div>
            <Select label="Sales account" value={income} onChange={setIncome} options={incomeOptions} placeholder="Leave blank to skip sales account" allowCustomValue={false} menuInPortal />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between"><span className="text-lg text-[var(--color-text-global)]">Purchases account</span>{historical("hist-purchases")}</div>
            <Select label="Purchases account" value={expense} onChange={setExpense} options={expenseOptions} placeholder="Leave blank to skip purchases account" allowCustomValue={false} menuInPortal />
          </div>
          {error ? <p role="alert" className="text-base text-[var(--color-negative)]">{error}</p> : null}
        </div>
        <footer className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] px-8 py-4">
          <span className="text-base text-[var(--color-text-secondary)]" aria-live="polite">{done}/{count}</span>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={onClose} disabled={running}>Cancel</Button>
            <Button variant="primary" disabled={(!income && !expense) || running} onClick={() => void run()}>{running ? "Running..." : "Run batch account change"}</Button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
