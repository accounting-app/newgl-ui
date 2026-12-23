import type { Transaction } from "@/modules/accounting/domain/models";

// RIGHTTOOL #104 Find And Replace in Transactions
// RightTool "Find And Replace in Transactions": text in the memo, the line descriptions and the payee. Amounts and accounts are never touched.

export type FindReplaceOptions = {
  find: string;
  replace: string;
  matchCase: boolean;
  fields: { memo: boolean; description: boolean; payee: boolean };
  from?: string;
  to?: string;
};

export type Change = { transactionId: string; date: string; field: "memo" | "description" | "payee"; before: string; after: string; lineIndex?: number };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function replaceText(text: string, o: Pick<FindReplaceOptions, "find" | "replace" | "matchCase">): string {
  if (!o.find) return text;
  return text.replace(new RegExp(escape(o.find), o.matchCase ? "g" : "gi"), () => o.replace);
}

/** Every piece of text that would change, in date order. */
export function planChanges(txns: Transaction[], o: FindReplaceOptions): Change[] {
  if (!o.find) return [];
  const out: Change[] = [];
  for (const t of txns) {
    if (t.status !== "POSTED" || t.reversedAt) continue;
    if (o.from && t.transactionDate < o.from) continue;
    if (o.to && t.transactionDate > o.to) continue;
    const check = (field: Change["field"], before: string | undefined, lineIndex?: number) => {
      if (!before) return;
      const after = replaceText(before, o);
      if (after !== before) out.push({ transactionId: t.id, date: t.transactionDate, field, before, after, lineIndex });
    };
    if (o.fields.memo) check("memo", t.memo);
    if (o.fields.payee) check("payee", t.payee);
    if (o.fields.description) t.postings.forEach((p, i) => check("description", p.description, i));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The update body for one transaction with its accepted changes applied. */
export function updateBody(t: Transaction, changes: Change[]) {
  const memo = changes.find((c) => c.field === "memo")?.after ?? t.memo;
  const payee = changes.find((c) => c.field === "payee")?.after ?? t.payee;
  return {
    transactionDate: t.transactionDate,
    dueDate: t.dueDate,
    referenceNumber: t.referenceNumber,
    memo,
    payee,
    accountLabel: t.accountLabel,
    paymentMethod: t.paymentMethod,
    details: t.details,
    sourceAccountId: t.sourceAccountId,
    postings: t.postings.map((p, i) => {
      const hit = changes.find((c) => c.field === "description" && c.lineIndex === i);
      return hit ? { ...p, description: hit.after } : p;
    })
  };
}

export type MemoMode = "memo-to-lines" | "lines-to-memo";

// RIGHTTOOL #212 Memo and Description Updating Tool
// RIGHTTOOL #96 Copy Info to Memo In Transactions
/** RightTool's memo tool: copy each transaction's memo onto its lines, or its line descriptions into the memo. */
export function planMemoTool(txns: Transaction[], mode: MemoMode, range: { from?: string; to?: string }): Change[] {
  const out: Change[] = [];
  for (const t of txns) {
    if (t.status !== "POSTED" || t.reversedAt) continue;
    if (range.from && t.transactionDate < range.from) continue;
    if (range.to && t.transactionDate > range.to) continue;
    if (mode === "memo-to-lines") {
      const memo = t.memo?.trim();
      if (!memo) continue;
      t.postings.forEach((p, i) => { if ((p.description ?? "") !== memo) out.push({ transactionId: t.id, date: t.transactionDate, field: "description", before: p.description ?? "", after: memo, lineIndex: i }); });
    } else {
      const joined = [...new Set(t.postings.map((p) => p.description?.trim()).filter((d): d is string => Boolean(d)))].join("; ");
      if (joined && joined !== (t.memo ?? "")) out.push({ transactionId: t.id, date: t.transactionDate, field: "memo", before: t.memo ?? "", after: joined });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
