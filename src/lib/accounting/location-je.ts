import type { Transaction } from "@/modules/accounting/domain/models";

type Posting = Transaction["postings"][number];

/** One amount of an expense category that belongs to another location. */
export type LocationMove = { accountId: string; amount: string; location: string };

const cents = (value: string | number) => Math.round((Number(value) || 0) * 100);

/**
 * The journal entry lines that move parts of an expense to other locations: each move debits the category in the
 * new location and credits it in the expense's own (`from`, which may be none). `available` is what is left to
 * move per category, in cents.
 */
export function locationMovePostings(moves: LocationMove[], from: string, available: ReadonlyMap<string, number>): { ok: true; postings: Posting[] } | { ok: false; error: string } {
  const used = moves.filter((move) => cents(move.amount) !== 0 || move.location.trim());
  if (used.length === 0) return { ok: false, error: "Enter a location and an amount to move." };
  if (used.some((move) => !move.accountId || cents(move.amount) <= 0 || !move.location.trim())) return { ok: false, error: "Every row needs a category, an amount above zero and a location." };
  const same = (location: string) => location.trim().toLowerCase() === from.trim().toLowerCase();
  if (used.some((move) => same(move.location))) return { ok: false, error: `The expense is already in ${from.trim()}. Choose another location.` };
  const wanted = new Map<string, number>();
  for (const move of used) wanted.set(move.accountId, (wanted.get(move.accountId) ?? 0) + cents(move.amount));
  if ([...wanted].some(([accountId, amount]) => amount > (available.get(accountId) ?? 0))) return { ok: false, error: "You can't move more than the expense has left in that category." };
  const line = (accountId: string, type: Posting["type"], amount: string, location: string): Posting => ({
    accountId,
    type,
    amount: cents(amount) / 100,
    ...(location.trim() ? { details: { location: location.trim() } } : {})
  });
  return { ok: true, postings: used.flatMap((move) => [line(move.accountId, "DEBIT", move.amount, move.location), line(move.accountId, "CREDIT", move.amount, from)]) };
}
