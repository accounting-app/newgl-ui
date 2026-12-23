"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { useSavePayee } from "@/lib/hooks/use-save-payee";
import { findUnlistedPayees, type PayeeCandidate } from "@/lib/payees/payee-discovery";
import { PAYEE_LIST_LABEL, type PayeeKind } from "@/lib/payees/payee-records";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { formatUsDate } from "@/shared/utils/date";
import type { Transaction } from "@/modules/accounting/domain/models";

const KIND_OPTIONS: { value: PayeeKind; label: string }[] = [
  { value: "CUSTOMER", label: "Customer" },
  { value: "VENDOR", label: "Vendor" }
];

type Row = PayeeCandidate & { selected: boolean; kind: PayeeKind };

// Names typed on transactions (a register, an expense ...) that never reached the
// Customers, Vendors or Employees lists. Shows how many there are and lets the user
// add them, choosing the list for each one.
export function UnlistedPayeesBanner() {
  const { toast } = useToast();
  const services = useMemo(() => getServiceContainer(), []);
  // RIGHTTOOL #148 Copy Payee Into A New Customer/Vendor (closest implementation: create a customer or vendor from a payee name)
  const { savePayee, hydrated, loadError, customers, vendors, employees } = useSavePayee();
  const [txns, setTxns] = useState<Transaction[] | null>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    services.transactionService.listTransactions({}).then(setTxns).catch(() => setTxns([]));
  }, [services]);

  const candidates = useMemo(
    // RIGHTTOOL #132 Quick Create Payees From Memo (closest implementation: add payees found in transactions)
    () => (txns && hydrated && !loadError ? findUnlistedPayees(txns, [...customers, ...vendors, ...employees].map((p) => p.name)) : []),
    [txns, hydrated, loadError, customers, vendors, employees]
  );

  // Names used on transactions are added to their lists automatically, like QuickBooks does
  // (money out -> Vendors, money in -> Customers). Each name is tried once per visit; anything
  // that fails stays in the banner below for a manual review.
  const tried = useRef(new Set<string>());
  const [autoAdding, setAutoAdding] = useState(false);
  useEffect(() => {
    const todo = candidates.filter((c) => !tried.current.has(c.name.toLowerCase()));
    if (todo.length === 0 || autoAdding) return;
    todo.forEach((c) => tried.current.add(c.name.toLowerCase()));
    setAutoAdding(true);
    void (async () => {
      const counts: Record<PayeeKind, number> = { CUSTOMER: 0, VENDOR: 0, EMPLOYEE: 0 };
      for (const c of todo) {
        try {
          const result = await savePayee({ id: crypto.randomUUID(), name: c.name, kind: c.suggestedKind });
          if (result.created) counts[c.suggestedKind] += 1;
        } catch {
          // stays listed in the banner
        }
      }
      const parts = (Object.keys(counts) as PayeeKind[]).filter((k) => counts[k] > 0).map((k) => `${counts[k]} to ${PAYEE_LIST_LABEL[k]}`);
      if (parts.length > 0) toast({ variant: "success", title: "Payees from your transactions were added", description: parts.join(", ") });
      setAutoAdding(false);
    })();
  }, [candidates, autoAdding, savePayee, toast]);

  function openDialog() {
    setRows(candidates.map((c) => ({ ...c, selected: true, kind: c.suggestedKind })));
    setOpen(true);
  }

  async function addSelected() {
    const chosen = rows.filter((r) => r.selected);
    if (chosen.length === 0) return;
    setSaving(true);
    const counts: Record<PayeeKind, number> = { CUSTOMER: 0, VENDOR: 0, EMPLOYEE: 0 };
    let failed = 0;
    for (const row of chosen) {
      try {
        const result = await savePayee({ id: crypto.randomUUID(), name: row.name, kind: row.kind });
        if (result.created) counts[row.kind] += 1;
      } catch {
        failed += 1;
      }
    }
    setSaving(false);
    setOpen(false);
    const parts = (Object.keys(counts) as PayeeKind[]).filter((k) => counts[k] > 0).map((k) => `${counts[k]} to ${PAYEE_LIST_LABEL[k]}`);
    toast(
      failed === 0
        ? { variant: "success", title: "Payees added", description: parts.join(", ") || undefined }
        : { variant: "error", title: `${failed} ${failed === 1 ? "payee" : "payees"} could not be added`, description: parts.length ? `Added ${parts.join(", ")}.` : undefined }
    );
  }

  if (candidates.length === 0 || autoAdding) return null;
  const selectedCount = rows.filter((r) => r.selected).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-4 py-3 text-sm text-[var(--color-text-global)]">
        <p>
          <span className="font-semibold">{candidates.length}</span> {candidates.length === 1 ? "name" : "names"} on your transactions {candidates.length === 1 ? "isn't" : "aren't"} in Customers, Vendors or Employees yet.
        </p>
        <Button variant="primary" onClick={openDialog}>
          Review and add
        </Button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add payees from your transactions" size="lg">
        <p className="mb-3 text-sm text-[var(--color-text-primary)]">
          Pick the list each name belongs in. We guessed from the transaction types (money out is a vendor, money in is a customer), so check them.
        </p>
        <div className="mb-2 flex items-center justify-between text-sm">
          <Checkbox
            label={`Select all (${rows.length})`}
            checked={rows.length > 0 && rows.every((r) => r.selected)}
            onChange={(e) => setRows((current) => current.map((r) => ({ ...r, selected: e.target.checked })))}
          />
          <span>{selectedCount} selected</span>
        </div>
        <div className="max-h-[420px] overflow-y-auto rounded-lg border border-[var(--color-divider-tertiary)]">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 bg-[var(--color-container-background-primary)] text-left text-xs uppercase">
              <tr className="border-b border-[var(--color-divider-tertiary)]">
                <th className="w-10 px-3 py-2" />
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Used</th>
                <th className="w-44 px-3 py-2">Add to</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.name} className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      className="qbo-checkbox"
                      aria-label={`Add ${row.name}`}
                      checked={row.selected}
                      onChange={(e) => setRows((current) => current.map((r, i) => (i === index ? { ...r, selected: e.target.checked } : r)))}
                    />
                  </td>
                  <td className="px-3 py-2 font-medium text-[var(--color-text-global)]">{row.name}</td>
                  <td className="px-3 py-2 text-[var(--color-text-primary)]">
                    {row.uses} {row.uses === 1 ? "time" : "times"}, last {formatUsDate(row.lastDate)}
                  </td>
                  <td className="px-3 py-2">
                    <Select
                      value={row.kind}
                      onChange={(value) => setRows((current) => current.map((r, i) => (i === index ? { ...r, kind: value as PayeeKind } : r)))}
                      options={KIND_OPTIONS}
                      placeholder="Add to"
                      allowCustomValue={false}
                      optionSize="sm"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void addSelected()} disabled={selectedCount === 0 || saving}>
            {saving ? "Adding..." : `Add ${selectedCount} ${selectedCount === 1 ? "payee" : "payees"}`}
          </Button>
        </div>
      </Modal>
    </>
  );
}
