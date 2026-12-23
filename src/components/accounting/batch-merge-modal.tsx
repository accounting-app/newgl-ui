"use client";

import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

// RIGHTTOOL #204 Merge Customer/Vendors
/**
 * RightTool "Merge Customer/Vendors": tick several on the list, pick the one they should all become. Every other ticked
 * contact's transactions move into it and the others are deleted (one merge each, so a failure stops at that contact).
 */
export function BatchMergeModal({
  contacts,
  noun,
  onMerge,
  onClose,
  onDone
}: {
  contacts: { id: string; name: string }[];
  noun: "customer" | "vendor";
  onMerge: (fromId: string, intoId: string) => Promise<unknown>;
  onClose: () => void;
  onDone: (merged: number) => void;
}) {
  const [intoId, setIntoId] = useState(contacts[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const others = contacts.filter((c) => c.id !== intoId);

  async function run() {
    setBusy(true);
    setError(null);
    let merged = 0;
    for (const c of others) {
      try {
        await onMerge(c.id, intoId);
        merged += 1;
      } catch (err) {
        setError(`${merged} merged, then "${c.name}" failed: ${err instanceof Error ? err.message : "could not merge"}`);
        setBusy(false);
        if (merged > 0) onDone(merged);
        return;
      }
    }
    onDone(merged);
  }

  return (
    <Modal open onClose={onClose} title={`Merge ${noun}s`} size="md">
      <div className="mb-5 flex gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-4 text-base text-[var(--color-text-primary)]">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-link-action)]" aria-hidden="true" />
        <p>Save any addresses, phone numbers or other details you want to keep. The {noun}s you merge away are deleted and their details are not carried over. This can't be undone.</p>
      </div>
      <Select label={`Keep this ${noun}`} value={intoId} onChange={setIntoId} options={contacts.map((c) => ({ value: c.id, label: c.name }))} placeholder={`Choose a ${noun}`} allowCustomValue={false} menuInPortal />
      <p className="mt-4 text-sm text-[var(--color-text-primary)]">
        {others.length === 0 ? "Choose the one to keep." : `Merged into it and deleted: ${others.map((c) => c.name).join(", ")}.`}
      </p>
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3 border-t border-[var(--color-divider-tertiary)] pt-5">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => void run()} disabled={busy || others.length === 0 || !intoId}>{busy ? "Merging..." : `Merge ${others.length}`}</Button>
      </div>
    </Modal>
  );
}
