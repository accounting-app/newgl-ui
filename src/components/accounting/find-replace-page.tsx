"use client";

import { useMemo, useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { DateField } from "@/components/ui/date-field";
import { InputField } from "@/components/ui/input-field";
import { useToast } from "@/components/ui/toast/toast-context";
import { planChanges, planMemoTool, updateBody, type Change, type MemoMode } from "@/lib/accounting/find-replace";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Transaction } from "@/modules/accounting/domain/models";

const FIELD_LABEL = { memo: "Memo", description: "Line description", payee: "Payee" } as const;
const show = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const key = (c: Change) => `${c.transactionId}:${c.field}:${c.lineIndex ?? ""}`;

// RIGHTTOOL #104 Find And Replace in Transactions
/** RightTool's Find and Replace and memo tool, for posted transactions: look at every change first, untick any, then apply. Amounts and accounts never change. */
export function FindReplacePage() {
  const { toast } = useToast();
  const [mode, setMode] = useState<"find" | MemoMode>("find");
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [fields, setFields] = useState({ memo: true, description: true, payee: false });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [txns, setTxns] = useState<Transaction[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState(false);

  async function preview() {
    setLoading(true);
    try {
      setTxns(await getServiceContainer().transactionService.listTransactions({ status: "POSTED" }));
      setSkipped(new Set());
    } catch {
      toast({ variant: "error", title: "Could not load the transactions" });
    } finally {
      setLoading(false);
    }
  }
  const changes = useMemo(() => {
    if (!txns) return [];
    return mode === "find" ? planChanges(txns, { find, replace, matchCase, fields, from, to }) : planMemoTool(txns, mode, { from, to });
  }, [txns, mode, find, replace, matchCase, fields, from, to]);
  const accepted = changes.filter((c) => !skipped.has(key(c)));
  const ready = mode === "find" ? find.length > 0 : true;

  async function apply() {
    if (!txns || accepted.length === 0) return;
    const ok = await requestConfirmation({ title: `Change ${accepted.length} piece${accepted.length === 1 ? "" : "s"} of text?`, message: "Posted transactions are updated in place. Only memos, line descriptions and payee names change, never amounts or accounts.", confirmLabel: "Apply", cancelLabel: "Cancel" });
    if (!ok) return;
    setApplying(true);
    const byTxn = new Map<string, Change[]>();
    for (const c of accepted) byTxn.set(c.transactionId, [...(byTxn.get(c.transactionId) ?? []), c]);
    let done = 0;
    for (const [id, list] of byTxn) {
      const t = txns.find((x) => x.id === id);
      if (!t) continue;
      try { await getServiceContainer().transactionService.updateTransaction(id, updateBody(t, list) as never); done += 1; } catch { /* counted below */ }
    }
    setApplying(false);
    toast(done === byTxn.size ? { variant: "success", title: `${done} transaction${done === 1 ? "" : "s"} updated` } : { variant: "error", title: `Updated ${done} of ${byTxn.size} transactions` });
    await preview();
  }

  const tab = (value: typeof mode, label: string) => (
    <button type="button" aria-pressed={mode === value} onClick={() => { setMode(value); }} className={`rounded-full border px-4 py-1.5 text-sm ${mode === value ? "border-[var(--color-qbo-green)] bg-[var(--color-container-background-secondary)] font-medium text-[var(--color-text-global)]" : "border-[var(--color-divider-tertiary)] text-[var(--color-text-primary)]"}`}>{label}</button>
  );

  return (
    <div className="px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-4`}>Find and replace</h1>
      <div className="mb-4 flex flex-wrap gap-2">{tab("find", "Find and replace text")}{tab("memo-to-lines", "Copy memo to line descriptions")}{tab("lines-to-memo", "Copy line descriptions to memo")}</div>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        {mode === "find" ? (
          <>
            <div className="w-64"><InputField label="Find" value={find} onChange={(e) => setFind(e.target.value)} /></div>
            <div className="w-64"><InputField label="Replace with" value={replace} onChange={(e) => setReplace(e.target.value)} /></div>
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />Match case</label>
          </>
        ) : null}
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">From date</label><DateField value={from} onChange={setFrom} /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">To date</label><DateField value={to} onChange={setTo} /></div>
      </div>
      {mode === "find" ? (
        <div className="mb-4 flex flex-wrap gap-5 text-sm">
          {(["memo", "description", "payee"] as const).map((f) => (
            <label key={f} className="flex items-center gap-2"><input type="checkbox" checked={fields[f]} onChange={(e) => setFields({ ...fields, [f]: e.target.checked })} />{FIELD_LABEL[f]}</label>
          ))}
        </div>
      ) : null}
      <Button variant="primary" disabled={!ready || loading} onClick={() => void preview()}>{loading ? "Searching..." : txns ? "Search again" : "Preview changes"}</Button>

      {txns ? (
        <div className="mt-6">
          <div className="mb-2 flex items-center gap-4 text-sm">
            <span className="font-medium text-[var(--color-text-global)]">{changes.length} change{changes.length === 1 ? "" : "s"} found, {accepted.length} selected</span>
            <Button variant="primary" disabled={accepted.length === 0 || applying} onClick={() => void apply()}>{applying ? "Applying..." : `Apply ${accepted.length}`}</Button>
          </div>
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs font-semibold uppercase">
                <th className="w-10 px-2 py-2"><input type="checkbox" aria-label="Select all" checked={changes.length > 0 && accepted.length === changes.length} onChange={(e) => setSkipped(e.target.checked ? new Set() : new Set(changes.map(key)))} /></th>
                <th className="w-28 px-2 py-2">Date</th><th className="w-36 px-2 py-2">Field</th><th className="px-2 py-2">Now</th><th className="px-2 py-2">Will become</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={key(c)} className="border-b border-[var(--color-divider-tertiary)]">
                  <td className="px-2 py-2"><input type="checkbox" aria-label="Apply this change" checked={!skipped.has(key(c))} onChange={() => setSkipped((cur) => { const next = new Set(cur); if (next.has(key(c))) next.delete(key(c)); else next.add(key(c)); return next; })} /></td>
                  <td className="px-2 py-2">{show(c.date)}</td><td className="px-2 py-2">{FIELD_LABEL[c.field]}</td>
                  <td className="break-words px-2 py-2 text-[var(--color-text-primary)]">{c.before}</td><td className="break-words px-2 py-2 text-[var(--color-text-global)]">{c.after}</td>
                </tr>
              ))}
              {changes.length === 0 ? <tr><td colSpan={5} className="px-2 py-8 text-center text-[var(--color-text-primary)]">Nothing to change.</td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
