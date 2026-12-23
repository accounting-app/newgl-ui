import { tokenizeCsvText } from "@/modules/accounting/domain/parse-csv";
import type { RegisterEntry } from "@/modules/accounting/domain/models";

// The helpers behind RightTool's Reconcile tools: search for an amount, progress counts, matching pairs, matching by
// reference numbers, the statement helper, the CSV export, and noticing edited transactions.

export type RecEntry = Pick<RegisterEntry, "transactionId" | "date" | "payment" | "deposit" | "refNumber" | "memo" | "payee">;

const cents = (n: number) => Math.round(n * 100);
export const entryAmount = (e: Pick<RegisterEntry, "payment" | "deposit">) => e.payment ?? e.deposit ?? 0;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/** "100", "$1,250.50" -> a number; null when it isn't one. */
export function parseAmountText(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Math.abs(Number(cleaned));
}

/** Search for amount: the rows (in the order shown) whose amount equals the typed one. */
export function amountMatchIds(rows: RecEntry[], text: string): string[] {
  const target = parseAmountText(text);
  if (target === null) return [];
  return rows.filter((e) => cents(entryAmount(e)) === cents(target)).map((e) => e.transactionId);
}

/** Reconcile progress: cleared, not cleared, and total, for the rows shown. */
export function progressCounts(rows: RecEntry[], cleared: Set<string>) {
  const done = rows.filter((e) => cleared.has(e.transactionId)).length;
  return { cleared: done, uncleared: rows.length - done, total: rows.length };
}

/**
 * Check matching payments and deposits: a payment and a deposit for exactly the same amount, dated within `daysBack`
 * before / `daysForward` after the payment. Each row is used once; the closest dates pair first.
 * Only rows not yet cleared are looked at.
 */
export function findMatchingPairs(rows: RecEntry[], cleared: Set<string>, daysBack: number, daysForward: number): Array<[string, string]> {
  const open = rows.filter((e) => !cleared.has(e.transactionId));
  const payments = open.filter((e) => (e.payment ?? 0) > 0).sort((a, b) => a.date.localeCompare(b.date));
  const deposits = open.filter((e) => (e.deposit ?? 0) > 0);
  const used = new Set<string>();
  const pairs: Array<[string, string]> = [];
  for (const payment of payments) {
    let best: RecEntry | null = null;
    let bestGap = Infinity;
    for (const deposit of deposits) {
      if (used.has(deposit.transactionId) || cents(deposit.deposit ?? 0) !== cents(payment.payment ?? 0)) continue;
      const gap = dayNumber(deposit.date) - dayNumber(payment.date);
      if (gap < -daysBack || gap > daysForward) continue;
      if (Math.abs(gap) < bestGap) { best = deposit; bestGap = Math.abs(gap); }
    }
    if (best) { used.add(best.transactionId); pairs.push([payment.transactionId, best.transactionId]); }
  }
  return pairs;
}

/** Match from reference numbers: the rows whose Ref No. is in the list (case and spaces ignored). */
export function matchByReferences(rows: RecEntry[], text: string): { matched: string[]; missing: string[] } {
  const refs = [...new Set(text.split(/[\s,;]+/).map((r) => r.trim()).filter(Boolean))];
  const byRef = new Map<string, string[]>();
  for (const e of rows) if (e.refNumber) byRef.set(e.refNumber.trim().toLowerCase(), [...(byRef.get(e.refNumber.trim().toLowerCase()) ?? []), e.transactionId]);
  const matched: string[] = [];
  const missing: string[] = [];
  for (const ref of refs) {
    const hit = byRef.get(ref.toLowerCase());
    if (hit) matched.push(...hit); else missing.push(ref);
  }
  return { matched: [...new Set(matched)], missing };
}

export type StatementLine = { date: string; amount: number; description: string };

function toIsoDate(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(t);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}
function toMoney(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const negative = /^\(.*\)$/.test(t) || t.startsWith("-");
  const n = Number(t.replace(/[()$,\s-]/g, ""));
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

/** A bank statement CSV: needs a date column and either an Amount column or Debit/Credit columns. Signed amounts: money in is positive. */
export function parseStatementCsv(text: string): StatementLine[] | string {
  const rows = tokenizeCsvText(text);
  if (rows.length < 2) return "The file has no rows.";
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const dateCol = col("date");
  const amountCol = head.findIndex((h) => h === "amount" || h === "amt");
  const debitCol = col("debit", "withdrawal", "money out");
  const creditCol = col("credit", "deposit", "money in");
  const descCol = col("description", "memo", "payee", "name", "details");
  if (dateCol < 0) return "No Date column found in the first row.";
  if (amountCol < 0 && debitCol < 0 && creditCol < 0) return "No Amount (or Debit / Credit) column found in the first row.";
  const lines: StatementLine[] = [];
  for (const row of rows.slice(1)) {
    const date = toIsoDate(row[dateCol] ?? "");
    if (!date) continue;
    let amount: number | null;
    if (amountCol >= 0) amount = toMoney(row[amountCol] ?? "");
    else {
      const out = debitCol >= 0 ? toMoney(row[debitCol] ?? "") : null;
      const inn = creditCol >= 0 ? toMoney(row[creditCol] ?? "") : null;
      amount = inn !== null && inn !== 0 ? Math.abs(inn) : out !== null && out !== 0 ? -Math.abs(out) : null;
    }
    if (amount === null || amount === 0) continue;
    lines.push({ date, amount, description: descCol >= 0 ? (row[descCol] ?? "").trim() : "" });
  }
  return lines.length ? lines : "No rows with a date and an amount were found.";
}

/**
 * Statement helper: each statement line is matched to one open transaction with the same amount whose date is within
 * `windowDays` of the line's date (closest first). `creditNormal` accounts (credit cards) list charges as positive lines.
 * Returns what matched, which statement lines found nothing, and which transactions are not on the statement.
 */
export function matchStatement(lines: StatementLine[], rows: RecEntry[], cleared: Set<string>, windowDays: number, creditNormal: boolean) {
  const open = rows.filter((e) => !cleared.has(e.transactionId));
  const used = new Set<string>();
  const matched: Array<{ line: StatementLine; transactionId: string }> = [];
  const unmatchedLines: StatementLine[] = [];
  for (const line of lines) {
    const paymentSide = creditNormal ? line.amount > 0 : line.amount < 0;
    let best: RecEntry | null = null;
    let bestGap = Infinity;
    for (const e of open) {
      if (used.has(e.transactionId)) continue;
      const side = (e.payment ?? 0) > 0;
      if (side !== paymentSide || cents(entryAmount(e)) !== cents(Math.abs(line.amount))) continue;
      const gap = Math.abs(dayNumber(e.date) - dayNumber(line.date));
      if (gap <= windowDays && gap < bestGap) { best = e; bestGap = gap; }
    }
    if (best) { used.add(best.transactionId); matched.push({ line, transactionId: best.transactionId }); } else unmatchedLines.push(line);
  }
  return { matched, unmatchedLines, notOnStatement: open.filter((e) => !used.has(e.transactionId)) };
}

// RIGHTTOOL #101 Highlight Edited Transactions
/** The rows whose details changed between the first load and now (RightTool's "Highlight edited transactions"). */
export function changedTransactionIds(before: RegisterEntry[], after: RegisterEntry[]): string[] {
  const sig = (e: RegisterEntry) => [e.date, e.payment ?? "", e.deposit ?? "", e.payee ?? "", e.memo ?? "", e.refNumber ?? "", e.accountLabel ?? ""].join("|");
  const was = new Map(before.map((e) => [e.transactionId, sig(e)]));
  return after.filter((e) => was.has(e.transactionId) && was.get(e.transactionId) !== sig(e)).map((e) => e.transactionId);
}

/**
 * The balance to type into a new reconciliation when "Re-Reconcile" is used: the last statement's ending balance when the
 * books no longer match it (something reconciled was changed), otherwise today's cleared-and-uncleared balance.
 */
export function reReconcileValues(args: { beginningBalance: number; creditNormal: boolean; rows: RecEntry[]; today: string; lastStatement: { date: string; balance: number } | null; matchesLast: boolean }) {
  if (!args.matchesLast && args.lastStatement) return { date: args.lastStatement.date, balance: args.lastStatement.balance, source: "last statement" as const };
  let decreases = 0, increases = 0;
  for (const e of args.rows) {
    if (e.date > args.today) continue;
    decreases += (args.creditNormal ? e.deposit : e.payment) ?? 0;
    increases += (args.creditNormal ? e.payment : e.deposit) ?? 0;
  }
  return { date: args.today, balance: Math.round((args.beginningBalance - decreases + increases) * 100) / 100, source: "current balance" as const };
}
