"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { NumberField } from "@/components/ui/number-field";
import { Textarea } from "@/components/ui/textarea";
import { findMatchingPairs, matchByReferences, matchStatement, parseStatementCsv, type RecEntry } from "@/lib/accounting/reconcile-tools";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const days = (text: string, fallback: number) => (text.trim() !== "" && Number.isFinite(Number(text)) && Number(text) >= 0 ? Math.floor(Number(text)) : fallback);

type CommonProps = { open: boolean; onClose: () => void; rows: RecEntry[]; cleared: Set<string>; onApply: (transactionIds: string[]) => void };

// RIGHTTOOL #185 Check Matching Payments And Deposits
/** RightTool "Check Matching Payments And Deposits": ticks a payment and a deposit of the same amount that fall inside the time frame you choose. */
export function MatchingPairsModal({ open, onClose, rows, cleared, onApply }: CommonProps) {
  const [back, setBack] = useState("5");
  const [forward, setForward] = useState("5");
  const pairs = useMemo(() => findMatchingPairs(rows, cleared, days(back, 5), days(forward, 5)), [rows, cleared, back, forward]);
  return (
    <Modal open={open} onClose={onClose} title="Check matching payments and deposits" size="md">
      <p className="mb-4 text-sm text-[var(--color-text-primary)]">Finds a payment and a deposit for exactly the same amount and ticks both. A deposit counts when it is dated within the days you set around the payment.</p>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <NumberField label="Days before the payment" value={back} onChange={(e) => setBack(e.target.value)} />
        <NumberField label="Days after the payment" value={forward} onChange={(e) => setForward(e.target.value)} />
      </div>
      <p className="mb-6 text-sm text-[var(--color-text-global)]">{pairs.length === 0 ? "No matching pairs found." : `Found ${pairs.length} matching pair${pairs.length === 1 ? "" : "s"} (${pairs.length * 2} transactions).`}</p>
      <div className="flex justify-between">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={pairs.length === 0} onClick={() => { onApply(pairs.flat()); onClose(); }}>Check them</Button>
      </div>
    </Modal>
  );
}

// RIGHTTOOL #191 Match Transactions from Ref Numbers
/** RightTool "Match Transactions from Ref Numbers": paste reference numbers, the rows carrying them are ticked. */
export function ReferenceMatchModal({ open, onClose, rows, onApply }: Omit<CommonProps, "cleared">) {
  const [text, setText] = useState("");
  const result = useMemo(() => matchByReferences(rows, text), [rows, text]);
  return (
    <Modal open={open} onClose={onClose} title="Match from reference numbers" size="md">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Paste the reference numbers (check numbers, deposit slips) one per line, or separated by commas or spaces.</p>
      <Textarea label="Reference numbers" value={text} onChange={(e) => setText(e.target.value)} rows={6} />
      {text.trim() ? (
        <p className="mt-3 text-sm text-[var(--color-text-global)]">
          {result.matched.length} transaction{result.matched.length === 1 ? "" : "s"} found.{result.missing.length ? ` Not found: ${result.missing.join(", ")}.` : ""}
        </p>
      ) : null}
      <div className="mt-6 flex justify-between">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={result.matched.length === 0} onClick={() => { onApply(result.matched); onClose(); setText(""); }}>Check them</Button>
      </div>
    </Modal>
  );
}

// RIGHTTOOL #202 Reconciliation Helper
/**
 * RightTool "Reconciliation Helper", bank statement side: load the statement as a CSV (Date and Amount, or Debit and Credit
 * columns), see which lines match an open transaction, which don't, and tick the matches.
 */
export function StatementHelperModal({ open, onClose, rows, cleared, creditNormal, onApply }: CommonProps & { creditNormal: boolean }) {
  const [text, setText] = useState("");
  const [window, setWindow] = useState("3");
  const [error, setError] = useState("");
  const parsed = useMemo(() => (text.trim() ? parseStatementCsv(text) : null), [text]);
  const lines = Array.isArray(parsed) ? parsed : null;
  const result = useMemo(() => (lines ? matchStatement(lines, rows, cleared, days(window, 3), creditNormal) : null), [lines, rows, cleared, window, creditNormal]);

  async function load(file: File | undefined) {
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name)) return setError("Use a CSV file. Save an Excel file as CSV first.");
    setError("");
    setText(await file.text());
  }
  return (
    <Modal open={open} onClose={onClose} title="Reconciliation helper: bank statement" size="lg">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Load your bank&apos;s CSV statement. Each line is matched to an open transaction with the same amount and a date within the days you set.</p>
      <div className="mb-3 flex flex-wrap items-end gap-4">
        <label className="text-sm text-[var(--color-text-global)]">Statement file<input type="file" accept=".csv,.txt" onChange={(e) => void load(e.target.files?.[0])} className="mt-1 block text-sm" /></label>
        <div className="w-40"><NumberField label="Days apart allowed" value={window} onChange={(e) => setWindow(e.target.value)} /></div>
      </div>
      <Textarea label="Or paste the CSV here" value={text} onChange={(e) => setText(e.target.value)} rows={4} />
      {error ? <p role="alert" className="mt-2 text-sm text-[var(--color-negative)]">{error}</p> : null}
      {typeof parsed === "string" ? <p role="alert" className="mt-2 text-sm text-[var(--color-negative)]">{parsed}</p> : null}
      {result ? (
        <div className="mt-4 grid gap-4 text-sm text-[var(--color-text-primary)] md:grid-cols-2">
          <div>
            <p className="mb-1 font-semibold text-[var(--color-text-global)]">Matched ({result.matched.length})</p>
            <ul className="max-h-40 overflow-auto">{result.matched.map((m) => <li key={m.transactionId}>{m.line.date} {money(Math.abs(m.line.amount))} {m.line.description}</li>)}</ul>
          </div>
          <div>
            <p className="mb-1 font-semibold text-[var(--color-text-global)]">On the statement, not in the books ({result.unmatchedLines.length})</p>
            <ul className="max-h-40 overflow-auto">{result.unmatchedLines.map((l, i) => <li key={i}>{l.date} {money(l.amount)} {l.description}</li>)}</ul>
          </div>
          <div className="md:col-span-2">
            <p className="mb-1 font-semibold text-[var(--color-text-global)]">In the books, not on the statement ({result.notOnStatement.length})</p>
            <ul className="max-h-32 overflow-auto">{result.notOnStatement.map((x) => <li key={x.transactionId}>{x.date} {money((x.payment ?? x.deposit ?? 0))} {x.payee ?? x.memo ?? ""}</li>)}</ul>
          </div>
        </div>
      ) : null}
      <div className="mt-6 flex justify-between">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button disabled={!result || result.matched.length === 0} onClick={() => { onApply(result!.matched.map((m) => m.transactionId)); onClose(); }}>Check the matched ones</Button>
      </div>
    </Modal>
  );
}
