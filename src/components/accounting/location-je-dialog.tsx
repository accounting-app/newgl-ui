"use client";

import { useEffect, useMemo, useState } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { locationMovePostings, type LocationMove } from "@/lib/accounting/location-je";
import { nextJournalNumber } from "@/lib/accounting/next-check-number";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const FIELD = "h-9 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 text-sm";

/**
 * "Location JE": a transaction has one location, so parts of a saved expense that belong to other locations are
 * moved there by a journal entry dated like the expense. The entry remembers which expense it came from.
 */
export function LocationJeDialog({ expense, accounts, locations, onClose }: { expense: Transaction; accounts: Account[]; locations: string[]; onClose: () => void }) {
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  const from = expense.details?.location ?? "";
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [rows, setRows] = useState<(LocationMove & { id: number })[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    services.transactionService.listTransactions().then(setTransactions).catch(() => setError("Could not load earlier entries. Close this and try again."));
  }, [services]);

  // What the expense put on each category, less what earlier Location JEs already moved away.
  const available = useMemo(() => {
    const left = new Map<string, number>();
    for (const line of expense.postings) if (line.type === "DEBIT") left.set(line.accountId, (left.get(line.accountId) ?? 0) + Math.round(line.amount * 100));
    for (const entry of transactions ?? []) {
      if (entry.status !== "POSTED" || entry.details?.allocationOf !== expense.id) continue;
      for (const line of entry.postings) if (line.type === "DEBIT") left.set(line.accountId, (left.get(line.accountId) ?? 0) - Math.round(line.amount * 100));
    }
    return left;
  }, [expense, transactions]);
  const categories = [...available.keys()];
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? "Unknown account";

  useEffect(() => {
    if (transactions === null || rows.length > 0) return;
    setRows(categories.map((accountId, i) => ({ id: i + 1, accountId, amount: "", location: "" })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions]);

  const update = (id: number, patch: Partial<LocationMove>) => setRows((current) => current.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  async function create() {
    if (!transactions) return;
    const built = locationMovePostings(rows, from, available);
    if (!built.ok) return setError(built.error);
    setSaving(true);
    setError(null);
    try {
      const number = nextJournalNumber(transactions);
      const entry = await services.transactionService.createTransaction({
        type: "JOURNAL_ENTRY",
        transactionDate: expense.transactionDate,
        referenceNumber: number,
        memo: `Location allocation of ${expense.payee ? `the expense to ${expense.payee}` : "an expense"}`,
        payee: expense.payee,
        accountLabel: name(built.postings[0]!.accountId),
        sourceAccountId: built.postings[0]!.accountId,
        postings: built.postings,
        details: { allocationOf: expense.id }
      });
      await services.transactionService.postTransaction(entry.id);
      toast({ variant: "success", title: `Journal entry ${number} created` });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the journal entry.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Location journal entry" onClick={(event) => event.stopPropagation()} className="max-h-full w-[680px] max-w-full overflow-y-auto rounded-lg bg-[var(--color-container-background-primary)] p-6 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--color-text-global)]">Location journal entry</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--color-icon-secondary)]"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <p className="mb-4 text-sm text-[var(--color-text-primary)]">
          Move parts of this expense from {from || "no location"} to other locations. It uses the expense as last saved, and creates a journal entry with the same date.
        </p>
        {transactions === null ? <p className="text-sm">{error ? null : "Loading…"}</p> : (
          <>
            {rows.map((row, index) => (
              <div key={row.id} className="mb-2 flex flex-wrap items-center gap-2">
                <select aria-label={`Row ${index + 1} category`} value={row.accountId} onChange={(event) => update(row.id, { accountId: event.target.value })} className={`${FIELD} w-[260px]`}>
                  {categories.map((id) => <option key={id} value={id}>{name(id)} ({money(available.get(id) ?? 0)} left)</option>)}
                </select>
                <input aria-label={`Row ${index + 1} amount`} inputMode="decimal" placeholder="Amount" value={row.amount} onChange={(event) => update(row.id, { amount: event.target.value })} className={`${FIELD} w-[110px] text-right`} />
                <input aria-label={`Row ${index + 1} location`} list="location-je-locations" placeholder="Move to location" value={row.location} onChange={(event) => update(row.id, { location: event.target.value })} className={`${FIELD} w-[180px]`} />
                <button type="button" aria-label={`Delete row ${index + 1}`} onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            ))}
            <datalist id="location-je-locations">{locations.map((l) => <option key={l} value={l} />)}</datalist>
            <button type="button" onClick={() => setRows((current) => [...current, { id: Math.max(0, ...current.map((r) => r.id)) + 1, accountId: categories[0] ?? "", amount: "", location: "" }])} className="text-sm font-medium text-[var(--color-ui-primary)] hover:underline">
              + Add row
            </button>
          </>
        )}
        {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={saving || transactions === null} onClick={() => void create()}>Create journal entry</Button>
        </div>
      </div>
    </div>
  );
}
