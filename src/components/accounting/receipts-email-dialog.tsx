"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast/toast-context";
import { getReceiptInbox, updateReceiptInbox, type ReceiptInbox } from "@/lib/services/receipts-service";

/** The company's receipts email address: copy it, switch it off, or replace it with a new one. */
export function ReceiptsEmailDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const [inbox, setInbox] = useState<ReceiptInbox | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getReceiptInbox().then(setInbox).catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the receipts address."));
  }, []);

  async function change(patch: { enabled?: boolean; regenerate?: boolean }) {
    if (patch.regenerate && !window.confirm("Make a new address? The old one stops working right away.")) return;
    setBusy(true);
    setError("");
    try {
      setInbox(await updateReceiptInbox(patch));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that change.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!inbox?.address) return;
    try {
      await navigator.clipboard.writeText(inbox.address);
      toast({ variant: "success", title: "Address copied" });
    } catch {
      toast({ variant: "error", title: "Could not copy. Select the address and copy it by hand." });
    }
  }

  return (
    <Modal open onClose={onClose} title="Email receipts to this company" size="md">
      <div className="space-y-4">
        {inbox && !inbox.configured ? (
          <p role="status" className="text-sm text-[var(--color-text-primary)]">Receiving email isn&apos;t set up on this server yet.</p>
        ) : inbox ? (
          <>
            <p className="text-sm text-[var(--color-text-primary)]">Forward or send photos and PDFs of receipts to this address. They appear under Receipts to review. Anyone with the address can send to it, so share it only with people you trust.</p>
            <input readOnly aria-label="Receipts email address" value={inbox.address ?? ""} onFocus={(event) => event.currentTarget.select()} className="w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 py-2 text-sm" />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void copy()}>Copy address</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void change({ enabled: !inbox.enabled })}>{inbox.enabled ? "Turn off" : "Turn on"}</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void change({ regenerate: true })}>Make a new address</Button>
            </div>
            {!inbox.enabled ? <p role="status" className="text-sm text-[var(--color-text-primary)]">Email receipts are off. Messages sent to the address are ignored.</p> : null}
          </>
        ) : null}
        {error ? <p role="alert" className="text-sm text-[var(--color-negative)]">{error}</p> : null}
      </div>
    </Modal>
  );
}
