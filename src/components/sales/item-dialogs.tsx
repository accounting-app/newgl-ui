"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { NumberField } from "@/components/ui/number-field";
import { listProductAuditLog, type ProductAuditEntry, type ProductOrService } from "@/lib/services/products-services-service";

/** "Adjust quantity": say what is on the shelf now; the count is set to it (and the change is written to the audit log). */
export function AdjustQuantityModal({ item, onClose, onSave }: { item: ProductOrService | null; onClose: () => void; onSave: (quantity: number) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (item) { setValue(String(item.quantityOnHand ?? 0)); setError(""); } }, [item]);
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0;
  async function save() {
    setSaving(true);
    setError("");
    try { await onSave(n); onClose(); } catch (err) { setError(err instanceof Error ? err.message : "Could not adjust the quantity."); } finally { setSaving(false); }
  }
  return (
    <Modal open={item !== null} onClose={onClose} title={item ? `Adjust quantity: ${item.name}` : "Adjust quantity"} size="sm">
      <p className="mb-4 text-sm text-[var(--color-text-primary)]">Quantity on hand now: <strong>{item?.quantityOnHand ?? 0}</strong>. Enter the count you have on the shelf.</p>
      <NumberField label="New quantity on hand" value={value} onChange={(e) => setValue(e.target.value)} />
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid || saving} onClick={() => void save()}>{saving ? "Saving..." : "Save"}</Button></div>
    </Modal>
  );
}

const ACTION: Record<ProductAuditEntry["action"], string> = { CREATED: "Created", UPDATED: "Edited", DELETED: "Deleted", STOCK_ADJUSTED: "Quantity adjusted" };

/** "View audit log" for one item: who changed what and when, newest first. `show` turns stored ids (accounts, vendors, parent) into names. */
export function ItemAuditLogModal({ item, show, onClose }: { item: ProductOrService | null; show: (field: string, value: unknown) => string; onClose: () => void }) {
  const [entries, setEntries] = useState<ProductAuditEntry[] | null>(null);
  useEffect(() => {
    if (!item) return;
    setEntries(null);
    listProductAuditLog(item.id).then(setEntries).catch(() => setEntries([]));
  }, [item]);
  return (
    <Modal open={item !== null} onClose={onClose} title={item ? `Audit log: ${item.name}` : "Audit log"} size="lg">
      {entries === null ? <p className="py-6 text-sm text-[var(--color-text-primary)]">Loading…</p> : entries.length === 0 ? <p className="py-6 text-sm text-[var(--color-text-primary)]">Nothing was recorded for this item. Changes made from now on will show here.</p> : (
        <table className="w-full text-left text-sm text-[var(--color-text-primary)]">
          <thead><tr className="border-b border-[var(--color-divider-tertiary)] text-xs uppercase text-[var(--color-text-global)]"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">User</th><th className="py-2 pr-3">Event</th><th className="py-2">Changes</th></tr></thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-b border-[var(--color-divider-tertiary)] align-top">
                <td className="whitespace-nowrap py-2 pr-3">{new Date(entry.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</td>
                <td className="py-2 pr-3">{entry.userEmail ?? ""}</td>
                <td className="py-2 pr-3">{ACTION[entry.action]}</td>
                <td className="py-2">{entry.changes.map((c) => <div key={c.field}><strong>{c.field}</strong>: {show(c.field, c.from)} → {show(c.field, c.to)}</div>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-4 flex justify-end"><Button variant="secondary" onClick={onClose}>Close</Button></div>
    </Modal>
  );
}

// RIGHTTOOL #97 Inventory Quantity Adjustment Enhancements
/** RightTool "Inventory Quantity Adjustment Enhancements": every inventory item in one list, with Zero all, then save the counts that changed. */
export function BulkAdjustQuantitiesModal({ items, open, onClose, onSave }: { items: ProductOrService[]; open: boolean; onClose: () => void; onSave: (changes: { id: string; quantity: number }[]) => Promise<void> }) {
  const inventory = items.filter((i) => i.type === "INVENTORY" && i.status === "ACTIVE");
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setValues(Object.fromEntries(inventory.map((i) => [i.id, String(i.quantityOnHand ?? 0)]))); setError(""); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const changes = inventory.flatMap((i) => { const n = Number(values[i.id]); return Number.isFinite(n) && n >= 0 && values[i.id]?.trim() !== "" && n !== (i.quantityOnHand ?? 0) ? [{ id: i.id, quantity: n }] : []; });
  async function save() {
    setSaving(true);
    setError("");
    try { await onSave(changes); onClose(); } catch (err) { setError(err instanceof Error ? err.message : "Could not adjust the quantities."); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Adjust quantities" size="lg">
      {inventory.length === 0 ? <p className="py-4 text-sm text-[var(--color-text-primary)]">There are no inventory items yet.</p> : (
        <>
          <div className="mb-3 flex gap-4 text-sm">
            <button type="button" onClick={() => setValues(Object.fromEntries(inventory.map((i) => [i.id, "0"])))} className="text-[var(--color-link-action)] hover:underline">Zero all</button>
            <button type="button" onClick={() => setValues(Object.fromEntries(inventory.map((i) => [i.id, String(i.quantityOnHand ?? 0)])))} className="text-[var(--color-link-action)] hover:underline">Reset</button>
          </div>
          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-[var(--color-divider-tertiary)] text-xs uppercase text-[var(--color-text-global)]"><th className="py-2">Item</th><th className="py-2 text-right">On hand now</th><th className="w-40 py-2 pl-4">New quantity</th></tr></thead>
              <tbody>
                {inventory.map((i) => (
                  <tr key={i.id} className="border-b border-[var(--color-divider-tertiary)]">
                    <td className="py-2">{i.name}</td>
                    <td className="py-2 text-right">{i.quantityOnHand ?? 0}</td>
                    <td className="py-1 pl-4"><input aria-label={`New quantity for ${i.name}`} inputMode="decimal" value={values[i.id] ?? ""} onChange={(e) => setValues({ ...values, [i.id]: e.target.value })} className="h-9 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-2 text-right" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={changes.length === 0 || saving} onClick={() => void save()}>{saving ? "Saving..." : `Save ${changes.length} change${changes.length === 1 ? "" : "s"}`}</Button></div>
    </Modal>
  );
}
