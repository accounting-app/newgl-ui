import type { Account } from "@/modules/accounting/domain/models";
import type { AccountMove } from "@/modules/accounting/application/contracts";

// Drag and drop in the Chart of accounts edit mode.
//  - A parent account can only change position among the other parent accounts; it can never become a sub-account.
//  - A sub-account can change position inside its parent, or move under any other parent of the same account type.
// A sub-account is named "Parent:Child", so moving it under another parent renames it (and anything below it).

export type ChartRow = { account: Account; depth: number; parentId: string | null };

type Place = "before" | "after";
export type MovePlan = { moves: AccountMove[]; error?: undefined } | { error: string; moves?: undefined };

const parentNameOf = (name: string) => (name.includes(":") ? name.slice(0, name.lastIndexOf(":")) : null);
const leafOf = (name: string) => name.slice(name.lastIndexOf(":") + 1);
const byOrder = (a: Account, b: Account) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name);

/** The account's parent, when that parent account exists in the list (otherwise it counts as a top-level account). */
function parentOf(account: Account, byName: Map<string, Account>): Account | null {
  const parentName = parentNameOf(account.name);
  const parent = parentName ? byName.get(parentName) : undefined;
  return parent && parent.category !== undefined ? parent : null;
}

function indexByName(accounts: Account[]): Map<string, Account> {
  return new Map(accounts.map((a) => [a.name, a]));
}

/** Rows in display order: each parent followed by its sub-accounts, siblings by position then name. */
export function orderedChartRows(accounts: Account[]): ChartRow[] {
  const byName = indexByName(accounts);
  const children = new Map<string | null, Account[]>();
  for (const account of accounts) {
    const key = parentOf(account, byName)?.id ?? null;
    children.set(key, [...(children.get(key) ?? []), account]);
  }
  const rows: ChartRow[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const account of (children.get(parentId) ?? []).sort(byOrder)) {
      rows.push({ account, depth, parentId });
      walk(account.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

function descendantsOf(account: Account, accounts: Account[]): Account[] {
  return accounts.filter((a) => a.name.startsWith(`${account.name}:`));
}

/**
 * What dropping `dragId` onto `targetId` does. `place` is where in the target row the pointer was
 * (top half = before, bottom half = after); it is ignored when a sub-account is dropped on a parent (it goes inside it).
 * `accounts` are the accounts of ONE section (Asset, Liability, ...).
 */
export function planAccountMove(accounts: Account[], dragId: string, targetId: string, place: Place): MovePlan {
  const drag = accounts.find((a) => a.id === dragId);
  const target = accounts.find((a) => a.id === targetId);
  if (!drag || !target) return { error: "That account is not in this section. Accounts can only be moved inside their own section." };
  if (drag.id === target.id) return { moves: [] };
  const byName = indexByName(accounts);
  const dragParent = parentOf(drag, byName);
  const targetParent = parentOf(target, byName);

  // Parent account: reorder among parents only.
  if (!dragParent) {
    if (targetParent) return { error: "A parent account can't be moved under another account. Drop it among the other parent accounts." };
    return { moves: reposition(accounts.filter((a) => !parentOf(a, byName)), drag, target, place) };
  }

  // Sub-account: into the target (when it is a parent) or next to it (when it is a sub-account).
  const newParent = targetParent ?? target;
  if (newParent.id === drag.id || descendantsOf(drag, accounts).some((a) => a.id === newParent.id)) return { error: "An account can't be moved under itself." };
  if (newParent.category !== drag.category) return { error: "Subaccounts must have the same type as their parents." };

  const siblings = accounts.filter((a) => parentOf(a, byName)?.id === newParent.id);
  const newName = `${newParent.name}:${leafOf(drag.name)}`;
  const renames: AccountMove[] = [];
  if (newName !== drag.name) {
    if (drag.locked) return { error: `"${drag.name}" is locked. Unlock it before moving it under another parent.` };
    if (accounts.some((a) => a.id !== drag.id && a.category === drag.category && a.name.toLowerCase() === newName.toLowerCase())) return { error: `There is already an account named "${newName}".` };
    const below = descendantsOf(drag, accounts);
    const locked = below.find((a) => a.locked);
    if (locked) return { error: `"${locked.name}" is locked. Unlock it before moving its parent.` };
    renames.push(...below.map((a) => ({ id: a.id, name: newName + a.name.slice(drag.name.length), sortOrder: a.sortOrder ?? 0 })));
  }

  const order = (targetParent ? reposition(siblings, drag, target, place) : [...siblings.filter((a) => a.id !== drag.id).sort(byOrder), drag].map((a, i) => ({ id: a.id, sortOrder: i }))).map((move) => (move.id === drag.id && newName !== drag.name ? { ...move, name: newName } : move));
  const taken = new Set(order.map((m) => m.id));
  return { moves: [...order, ...renames.filter((m) => !taken.has(m.id))] };
}

/** New sibling positions with `drag` placed before/after `target`; every sibling gets its index. */
function reposition(siblings: Account[], drag: Account, target: Account, place: Place): AccountMove[] {
  const list = siblings.filter((a) => a.id !== drag.id).sort(byOrder);
  const at = list.findIndex((a) => a.id === target.id);
  list.splice(place === "before" ? at : at + 1, 0, drag);
  return list.map((a, index) => ({ id: a.id, sortOrder: index }));
}
