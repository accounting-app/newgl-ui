"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { BULK_TEMPLATE, parseBulkRows } from "@/lib/accounting/register-bulk";
import type { ImportTransactionsInput, ImportTransactionsResult } from "@/modules/accounting/domain/models";

type Props = {
  open: boolean;
  onClose: () => void;
  mainAccountId: string;
  accounts: Array<{ id: string; name: string }>;
  onImport: (input: ImportTransactionsInput) => Promise<ImportTransactionsResult>;
};

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob(["﻿", BULK_TEMPLATE], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "register-bulk-template.csv";
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// RIGHTTOOL #146 Bulk Create In Register
/** RightTool "Bulk Create In Register": single-line transactions from a CSV (template included), posted against this register's account. */
export function BulkCreateModal({ open, onClose, mainAccountId, accounts, onImport }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const parsed = useMemo(() => (text.trim() ? parseBulkRows(text, accounts.filter((a) => a.id !== mainAccountId)) : null), [text, accounts, mainAccountId]);
  const ok = parsed && typeof parsed !== "string" ? parsed : null;

  async function create() {
    if (!ok || ok.rows.length === 0) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await onImport({ mainAccountId, rows: ok.rows });
      const failed = result.results.filter((r) => r.status === "FAILED").map((r) => r.error ?? "failed");
      if (failed.length === 0) { setText(""); onClose(); return; }
      setMessage(`${result.succeeded} created, ${result.failed} failed: ${[...new Set(failed)].join("; ")}`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't create the transactions.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Bulk create transactions" size="lg">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">
        Each row becomes one expense (Payment) or deposit (Deposit) in this register. Category is the name of the other account.{" "}
        <button type="button" onClick={downloadTemplate} className="text-[var(--color-link-action)] hover:underline">Download the template</button>
      </p>
      <div className="mb-3">
        <label className="text-sm text-[var(--color-text-global)]">CSV file
          <input type="file" accept=".csv,.txt" className="mt-1 block text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
        </label>
      </div>
      <Textarea label="Or paste the CSV here" value={text} onChange={(e) => setText(e.target.value)} rows={6} />
      {typeof parsed === "string" ? <p role="alert" className="mt-2 text-sm text-[var(--color-negative)]">{parsed}</p> : null}
      {ok ? (
        <div className="mt-3 text-sm text-[var(--color-text-primary)]">
          <p>{ok.rows.length} row{ok.rows.length === 1 ? "" : "s"} ready{ok.errors.length ? `, ${ok.errors.length} skipped:` : "."}</p>
          {ok.errors.length ? <ul className="max-h-28 overflow-auto text-[var(--color-negative)]">{ok.errors.map((e) => <li key={e}>{e}</li>)}</ul> : null}
        </div>
      ) : null}
      {message ? <p role="alert" className="mt-2 text-sm text-[var(--color-negative)]">{message}</p> : null}
      <div className="mt-6 flex justify-between">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!ok || ok.rows.length === 0 || busy} onClick={() => void create()}>{busy ? "Creating…" : `Create ${ok?.rows.length ?? 0}`}</Button>
      </div>
    </Modal>
  );
}
