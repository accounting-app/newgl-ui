import type { Transaction } from "@/modules/accounting/domain/models";

// RIGHTTOOL #262 Transaction Line Batcher
// RightTool SuperBatch / Transaction Line Batcher: change the account, class or location on the lines that match, in place.
// Amounts never change. The caller keeps the old postings so the batch can be undone.

export type LineFilter = { from?: string; to?: string; accountId?: string; payee?: string; types?: string[] };
export type LineChange = { accountId?: string; className?: string; location?: string };
export type BatchItem = { transactionId: string; date: string; payee: string; before: Transaction["postings"]; after: Transaction["postings"]; lines: number };

export function planLineBatch(txns: Transaction[], f: LineFilter, c: LineChange): BatchItem[] {
  if (!c.accountId && c.className === undefined && c.location === undefined) return [];
  const payee = f.payee?.trim().toLowerCase();
  const out: BatchItem[] = [];
  for (const t of txns) {
    if (t.status !== "POSTED" || t.reversedAt) continue;
    if (f.from && t.transactionDate < f.from) continue;
    if (f.to && t.transactionDate > f.to) continue;
    if (f.types?.length && !f.types.includes(t.type)) continue;
    if (payee && !(t.payee ?? "").toLowerCase().includes(payee)) continue;
    let lines = 0;
    const after = t.postings.map((p) => {
      if (f.accountId && p.accountId !== f.accountId) return p;
      lines += 1;
      const details = { ...(p.details ?? {}) };
      if (c.className !== undefined) { if (c.className) details.class = c.className; else delete details.class; }
      if (c.location !== undefined) { if (c.location) details.location = c.location; else delete details.location; }
      return { ...p, accountId: c.accountId ?? p.accountId, ...(Object.keys(details).length ? { details } : {}) };
    });
    // Only lines of the filtered account are touched; with no account filter every line is.
    if (lines === 0 || JSON.stringify(after) === JSON.stringify(t.postings)) continue;
    out.push({ transactionId: t.id, date: t.transactionDate, payee: t.payee ?? "", before: t.postings, after, lines });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
