// RIGHTTOOL #168 Balance Sheet Adjustment Tool
// RIGHTTOOL #169 Reallocate from Reports via Journal Entry
// Two journal-entry planners from RightTool: Reallocate (move part of a posted line to other accounts, classes or locations)
// and the Balance Sheet adjustment tool. Both only build the postings of a NEW journal entry; nothing posted is rewritten.

export type Side = "DEBIT" | "CREDIT";
export type PlannedPosting = { accountId: string; type: Side; amount: number; description?: string; details?: Record<string, string> };
const cents = (n: number) => Math.round(n * 100);

export type ReallocateTarget = { accountId: string; percent: number; className?: string; location?: string };

/**
 * Moves `amount` off a line (the opposite side to the line) and spreads it over the targets by percent, on the line's own side.
 * Percents must add up to 100; any odd cent lands on the last target.
 */
export function planReallocation(input: { sourceAccountId: string; sourceSide: Side; amount: number; sourceDetails?: Record<string, string>; targets: ReallocateTarget[]; memo?: string }): { postings: PlannedPosting[] } | { error: string } {
  const total = cents(input.amount);
  if (!(total > 0)) return { error: "Enter an amount above zero to move." };
  const targets = input.targets.filter((t) => t.accountId && t.percent > 0);
  if (targets.length === 0) return { error: "Add at least one destination with a percentage." };
  const percentSum = Math.round(targets.reduce((s, t) => s + t.percent, 0) * 100) / 100;
  if (percentSum !== 100) return { error: `The percentages add up to ${percentSum}, not 100.` };
  const opposite: Side = input.sourceSide === "DEBIT" ? "CREDIT" : "DEBIT";
  let left = total;
  const moved = targets.map((t, i) => {
    const part = i === targets.length - 1 ? left : Math.round((total * t.percent) / 100);
    left -= part;
    const details = { ...(t.className ? { class: t.className } : {}), ...(t.location ? { location: t.location } : {}) };
    return { accountId: t.accountId, type: input.sourceSide, amount: part / 100, description: input.memo, ...(Object.keys(details).length ? { details } : {}) } as PlannedPosting;
  });
  if (moved.some((m) => m.amount <= 0)) return { error: "A percentage is too small to move even one cent." };
  const sameAsSource = moved.every((m) => m.accountId === input.sourceAccountId && JSON.stringify(m.details ?? {}) === JSON.stringify(input.sourceDetails ?? {}));
  if (sameAsSource) return { error: "Everything would move back to where it already is." };
  return { postings: [{ accountId: input.sourceAccountId, type: opposite, amount: total / 100, description: input.memo, ...(input.sourceDetails ? { details: input.sourceDetails } : {}) }, ...moved] };
}

export type BalanceRow = { accountId: string; creditNormal: boolean; current: number; desired: number };

/**
 * Brings each account to its desired balance. An asset (debit normal) going up is a debit; a liability or equity going up is a credit.
 * The difference goes to the offset account (Retained Earnings), so the entry always balances.
 */
export function planBalanceAdjustment(rows: BalanceRow[], offsetAccountId: string): { postings: PlannedPosting[] } | { error: string } {
  const postings: PlannedPosting[] = [];
  let net = 0; // debits minus credits, in cents
  for (const r of rows) {
    if (r.accountId === offsetAccountId) continue;
    const delta = cents(r.desired) - cents(r.current);
    if (delta === 0) continue;
    const debit = r.creditNormal ? delta < 0 : delta > 0;
    postings.push({ accountId: r.accountId, type: debit ? "DEBIT" : "CREDIT", amount: Math.abs(delta) / 100 });
    net += debit ? Math.abs(delta) : -Math.abs(delta);
  }
  if (postings.length === 0) return { error: "No balances were changed." };
  if (net !== 0) postings.push({ accountId: offsetAccountId, type: net > 0 ? "CREDIT" : "DEBIT", amount: Math.abs(net) / 100 });
  return { postings };
}

export function postingsCsv(postings: PlannedPosting[], names: (id: string) => string): string {
  const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [["Account", "Debits", "Credits", "Description"], ...postings.map((p) => [names(p.accountId), p.type === "DEBIT" ? p.amount.toFixed(2) : "", p.type === "CREDIT" ? p.amount.toFixed(2) : "", p.description ?? ""])].map((r) => r.map(quote).join(",")).join("\r\n");
}

// RIGHTTOOL #197 Cost Allocation Tools
/** RightTool "Cost Allocation": spread an extra cost (freight, fees) over the lines in proportion to their amounts. Returns new amounts in cents; the last line takes any odd cent. */
export function allocateCost(amountsCents: number[], extraCents: number): number[] {
  const base = amountsCents.reduce((s, a) => s + Math.max(a, 0), 0);
  const eligible = amountsCents.map((a) => a > 0);
  if (base <= 0 || extraCents === 0) return amountsCents;
  const last = eligible.lastIndexOf(true);
  let left = extraCents;
  return amountsCents.map((a, i) => {
    if (!eligible[i]) return a;
    const share = i === last ? left : Math.round((extraCents * a) / base);
    left -= share;
    return a + share;
  });
}

/** An account's balance on a date, from the live posted entries (voided ones and their reversals are left out, as they cancel). */
export function balanceAsOf(accountId: string, creditNormal: boolean, asOf: string, txns: { status: string; reversedAt?: string; transactionDate: string; postings: { accountId: string; type: string; amount: number }[] }[]): number {
  let net = 0; // debits minus credits, in cents
  for (const t of txns) {
    if (t.status !== "POSTED" || t.reversedAt || t.transactionDate > asOf) continue;
    for (const p of t.postings) if (p.accountId === accountId) net += (p.type === "DEBIT" ? 1 : -1) * Math.round(p.amount * 100);
  }
  return (creditNormal ? -net : net) / 100;
}

/** What an account's live posted entries add up to between two dates: debits minus credits (positive = net debit). */
export function netDebitInRange(accountId: string, from: string, to: string, txns: Parameters<typeof balanceAsOf>[3]): number {
  let net = 0;
  for (const t of txns) {
    if (t.status !== "POSTED" || t.reversedAt || t.transactionDate < from || t.transactionDate > to) continue;
    for (const p of t.postings) if (p.accountId === accountId) net += (p.type === "DEBIT" ? 1 : -1) * Math.round(p.amount * 100);
  }
  return net / 100;
}

export type TbResult = { postings: PlannedPosting[]; unmatched: string[]; difference: number };

// RIGHTTOOL #217 Trial Balance Injector
/**
 * RightTool's Trial Balance Injector: lines of "Account, Debit, Credit" (comma or tab separated; a header line is skipped)
 * become one journal entry. Names are matched ignoring case; anything left over is put on the offset account so the entry balances.
 */
export function parseTrialBalance(text: string, accounts: { id: string; name: string }[], offsetId: string): TbResult {
  const byName = new Map(accounts.map((a) => [a.name.trim().toLowerCase(), a.id]));
  const postings: PlannedPosting[] = [];
  const unmatched: string[] = [];
  let net = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const cells = (raw.includes("\t") ? raw.split("\t") : raw.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"')) ?? []).map((c) => c.trim());
    const [name = "", d = "", c = ""] = cells;
    const num = (v: string) => Number(v.replace(/[$,\s]/g, "").replace(/^\((.*)\)$/, "-$1"));
    const debit = d ? num(d) : 0;
    const credit = c ? num(c) : 0;
    if (!name || Number.isNaN(debit) || Number.isNaN(credit) || (debit === 0 && credit === 0)) { if (name && !/^account$/i.test(name) && (d || c) && !(Number.isNaN(debit) && Number.isNaN(credit))) unmatched.push(name); continue; }
    const id = byName.get(name.toLowerCase());
    if (!id || id === offsetId) { unmatched.push(name); continue; }
    const net1 = Math.round(debit * 100) - Math.round(credit * 100);
    if (net1 > 0) postings.push({ accountId: id, type: "DEBIT", amount: net1 / 100 });
    else if (net1 < 0) postings.push({ accountId: id, type: "CREDIT", amount: -net1 / 100 });
    net += net1;
  }
  if (net !== 0) postings.push({ accountId: offsetId, type: net > 0 ? "CREDIT" : "DEBIT", amount: Math.abs(net) / 100 });
  return { postings, unmatched, difference: net / 100 };
}
