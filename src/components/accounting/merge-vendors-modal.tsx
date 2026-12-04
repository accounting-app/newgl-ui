"use client";

import { useMemo, useState } from "react";
import { ArrowDown, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import type { MergeCustomersResult } from "@/lib/services/customers-service";
import type { MergeVendorsResult } from "@/lib/services/vendors-service";

// QBO's "Merge contacts": pick the contact whose transactions move, and the contact they move into.
// Afterwards the first contact is deleted (its own details are not carried over). Works for vendors and customers.
export function MergeVendorsModal({
  vendors,
  fromVendorId,
  onMerge,
  onClose,
  noun = "vendor"
}: {
  vendors: { id: string; name: string; status: "ACTIVE" | "ARCHIVED" }[];
  /** The contact the panel was opened from; it starts as the "from" contact. */
  fromVendorId: string;
  onMerge: (fromId: string, intoId: string) => Promise<MergeVendorsResult | MergeCustomersResult>;
  onClose: () => void;
  noun?: "vendor" | "customer";
}) {
  const [fromId, setFromId] = useState(fromVendorId);
  const [intoId, setIntoId] = useState("");
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const active = useMemo(() => vendors.filter((v) => v.status === "ACTIVE"), [vendors]);
  const options = (excludeId?: string) => active.filter((v) => v.id !== excludeId).map((v) => ({ value: v.id, label: v.name, rightLabel: noun === "vendor" ? "Vendor" : "Customer" }));
  const canMerge = intoId !== "" && intoId !== fromId && !merging;

  async function merge() {
    if (!canMerge) return;
    setMerging(true);
    setError(null);
    try {
      await onMerge(fromId, intoId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not merge these contacts.");
      setMerging(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Merge contacts" size="md">
      <div className="mb-5 flex gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-4 text-base text-[var(--color-text-primary)]">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-link-action)]" aria-hidden="true" />
        <p>Save any addresses, phone numbers, or other details you want to keep. Once merged, all info from this contact will be permanently deleted.</p>
      </div>

      <p className="mb-4 text-sm text-[var(--color-icon-secondary)]">Only {noun}s can be merged into each other. {noun === "vendor" ? "Customers" : "Vendors"} and employees aren&apos;t listed here and are never changed.</p>

      <Select label="Merge transactions from" value={fromId} onChange={(value) => { setFromId(value); if (value === intoId) setIntoId(""); }} options={options()} placeholder={`Choose a ${noun}`} allowCustomValue={false} menuInPortal />
      <div className="my-4 flex justify-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-container-background-accent)] text-[var(--color-text-global)]">
          <ArrowDown className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <Select label="Into" value={intoId} onChange={setIntoId} options={options(fromId)} placeholder={`Choose a ${noun}`} allowCustomValue={false} menuInPortal />

      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3 border-t border-[var(--color-divider-tertiary)] pt-5">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => void merge()} disabled={!canMerge}>{merging ? "Merging..." : "Merge contacts"}</Button>
      </div>
    </Modal>
  );
}
