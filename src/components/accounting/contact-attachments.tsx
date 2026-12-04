"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { MAX_ATTACHMENT_BYTES } from "@/lib/hooks/use-form-attachments";
import { deleteReceipt, fetchReceiptFileUrl, listReceipts, uploadReceipt, type ReceiptRecord } from "@/lib/services/receipts-service";

// A vendor's or customer's files, kept as receipts of the "forms" kind with their id on them. Adding a
// file uploads it right away (max 20 MB), like QuickBooks; Remove deletes it.
export function ContactAttachments({ vendorId, customerId }: { vendorId?: string; customerId?: string }) {
  const [files, setFiles] = useState<ReceiptRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    listReceipts("forms")
      .then((all) => setFiles(all.filter((r) => (customerId ? r.customerId === customerId : r.vendorId === vendorId))))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load attachments"));
  }, [vendorId, customerId]);
  useEffect(load, [load]);

  async function add(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    const tooBig = [...list].find((f) => f.size > MAX_ATTACHMENT_BYTES);
    if (tooBig) return setError(`${tooBig.name} is over the 20 MB limit.`);
    setBusy(true);
    try {
      for (const file of list) await uploadReceipt(file, { zone: "forms", ...(customerId ? { customerId } : { vendorId }) });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload this file.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  async function open(file: ReceiptRecord) {
    try {
      window.open(await fetchReceiptFileUrl(file.id), "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this file.");
    }
  }
  async function remove(file: ReceiptRecord) {
    try {
      await deleteReceipt(file.id);
      setFiles((current) => current.filter((f) => f.id !== file.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove this file.");
    }
  }

  return (
    <div>
      <input ref={input} type="file" multiple className="hidden" aria-label="Choose files to attach" onChange={(e) => void add(e.target.files)} />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="block w-full rounded-lg border border-dashed border-[var(--color-divider-tertiary)] px-4 py-6 text-center hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-60"
      >
        <span className="text-base text-[var(--color-link-action)]">{busy ? "Uploading..." : "Add attachment"}</span>
        <span className="mt-1 block text-sm text-[var(--color-icon-secondary)]">Max file size: 20 MB</span>
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-[var(--color-negative)]">{error}</p> : null}
      {files.length > 0 ? (
        <ul className="mt-3">
          {files.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 border-b border-[var(--color-divider-tertiary)] py-2 text-sm">
              <button type="button" onClick={() => void open(file)} className="flex min-w-0 items-center gap-2 text-left text-[var(--color-link-action)] hover:underline">
                <Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{file.fileName}</span>
              </button>
              <button type="button" onClick={() => void remove(file)} aria-label={`Remove ${file.fileName}`} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
