"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, GripVertical, ListTree, Lock, LockOpen, Plus, Trash2, X } from "lucide-react";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { accountTypeKeyForCategory, DETAIL_TYPES_BY_ACCOUNT_TYPE } from "@/constants/account-detail-types";
import { typeChangeBlocker, typeChoices } from "@/lib/accounting/account-type-change";
import { orderedChartRows, planAccountMove } from "@/lib/accounting/chart-move";
import type { AccountService } from "@/modules/accounting/application/contracts";
import type { Account } from "@/modules/accounting/domain/models";

// QBO's "Open chart of accounts in edit mode": the accounts as editable rows, one block per kind of account.
const GROUPS: { key: string; label: string; categories: Account["category"][] }[] = [
  { key: "asset", label: "Asset", categories: ["BANK", "ACCOUNTS_RECEIVABLE", "OTHER_CURRENT_ASSET", "FIXED_ASSET"] },
  { key: "liability", label: "Liability", categories: ["ACCOUNTS_PAYABLE", "CREDIT_CARD", "OTHER_CURRENT_LIABILITY", "LONG_TERM_LIABILITY"] },
  { key: "equity", label: "Equity", categories: ["EQUITY"] },
  { key: "revenue", label: "Revenue", categories: ["INCOME", "OTHER_INCOME"] },
  { key: "expense", label: "Expense", categories: ["EXPENSE", "OTHER_EXPENSE"] }
];

/** The optional columns of the edit view (Account name, Account type and Detail type are always shown). */
export type EditColumn = "description" | "balance" | "bank";
export const EDIT_COLUMN_LABELS: Record<EditColumn, string> = { description: "Description", balance: "QuickBooks balance", bank: "Bank balance" };

const leafOf = (name: string) => name.slice(name.lastIndexOf(":") + 1);
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

function gridTemplate(columns: EditColumn[]): string {
  return ["96px", "minmax(0,2fr)", "minmax(0,1fr)", "minmax(0,1fr)", columns.includes("description") ? "minmax(0,1.3fr)" : null, columns.includes("balance") ? "110px" : null, columns.includes("bank") ? "110px" : null, "110px", "130px"].filter(Boolean).join(" ");
}

type Props = {
  accounts: Account[];
  accountService: AccountService;
  columns: EditColumn[];
  onReload: () => Promise<void>;
  onAdd: () => void;
  onAddSubaccount: (parent: Account) => void;
  onLog: (description: string) => void;
};

export function ChartEditMode({ accounts, accountService, columns, onReload, onAdd, onAddSubaccount, onLog }: Props) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; place: "before" | "after" } | null>(null);

  const groups = useMemo(
    () =>
      GROUPS.map((group) => {
        const rows = accounts.filter((a) => a.status !== "ARCHIVED" && group.categories.includes(a.category));
        return { ...group, accounts: rows, rows: orderedChartRows(rows) };
      }),
    [accounts]
  );
  const template = gridTemplate(columns);
  const [renumberSubaccounts, setRenumberSubaccounts] = useState(false);

  async function run(account: Account, work: () => Promise<void>, failure: string) {
    setBusyId(account.id);
    try {
      await work();
      await onReload();
    } catch (err) {
      toast({ variant: "error", title: failure, description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusyId(null);
    }
  }

  async function saveName(account: Account) {
    const typed = (drafts[account.id] ?? "").trim();
    setDrafts((current) => {
      const { [account.id]: _dropped, ...rest } = current;
      return rest;
    });
    // A sub-account shows only its own part of "Parent:Child"; the parent part stays as it is.
    const prefix = account.name.includes(":") ? account.name.slice(0, account.name.lastIndexOf(":") + 1) : "";
    const next = typed ? prefix + typed : "";
    if (!next || next === account.name) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { name: next });
      onLog(`Renamed "${account.name}" to "${next}"`);
    }, "Could not rename this account");
  }

  async function saveNumber(account: Account) {
    const typed = drafts[`n:${account.id}`]?.trim();
    setDrafts((current) => {
      const { [`n:${account.id}`]: _dropped, ...rest } = current;
      return rest;
    });
    if (!typed || typed === account.code) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { code: typed, ...(renumberSubaccounts ? { updateSubaccountNumbers: true } : {}) });
      onLog(`Changed the number of "${account.name}" to ${typed}`);
    }, "Could not change the account number");
  }

  async function saveType(account: Account, value: string) {
    const category = value as Account["category"];
    if (category === account.category) return;
    const first = DETAIL_TYPES_BY_ACCOUNT_TYPE[accountTypeKeyForCategory(category)]?.[0];
    await run(account, async () => {
      // The detail types differ by account type, so the first one of the new type is chosen.
      await accountService.updateAccount(account.id, { category, ...(first ? { subtype: first } : {}) });
      onLog(`Changed the account type of "${account.name}" to ${ACCOUNT_CATEGORY_LABELS[category]}`);
    }, "Could not change the account type");
  }

  async function saveDetail(account: Account, detail: string) {
    if (detail === (account.subtype ?? "")) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { subtype: detail });
      onLog(`Changed the detail type of "${account.name}" to "${detail}"`);
    }, "Could not change the detail type");
  }

  async function saveDescription(account: Account) {
    const next = drafts[`d:${account.id}`];
    setDrafts((current) => {
      const { [`d:${account.id}`]: _dropped, ...rest } = current;
      return rest;
    });
    if (next === undefined || next === (account.description ?? "")) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { description: next });
      onLog(`Changed the description of "${account.name}"`);
    }, "Could not save the description");
  }

  async function remove(account: Account) {
    const ok = await requestConfirmation({
      title: "Delete this account?",
      message: `"${account.name}" will be deleted. An account with transactions can't be deleted; make it inactive instead.`,
      confirmLabel: "Yes",
      cancelLabel: "No",
      warning: true
    });
    if (!ok) return;
    await run(account, async () => {
      await accountService.deleteAccount(account.id);
      onLog(`Deleted the account "${account.name}"`);
      toast({ variant: "success", title: "Account deleted", description: `"${account.name}" was removed from the chart of accounts.` });
    }, "Could not delete this account");
  }

  async function setLocked(account: Account, locked: boolean) {
    if (locked === Boolean(account.locked)) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { locked });
      onLog(`${locked ? "Locked" : "Unlocked"} the account "${account.name}"`);
    }, locked ? "Could not lock this account" : "Could not unlock this account");
  }

  async function drop(groupAccounts: Account[], targetId: string, place: "before" | "after") {
    const id = dragId;
    setDragId(null);
    setOver(null);
    if (!id) return;
    const plan = planAccountMove(groupAccounts, id, targetId, place);
    if (plan.error) return void toast({ variant: "error", title: "Can't move this account here", description: plan.error });
    const moves = plan.moves ?? [];
    if (moves.length === 0) return;
    const moved = groupAccounts.find((a) => a.id === id);
    const target = groupAccounts.find((a) => a.id === targetId);
    if (!moved) return;
    await run(moved, async () => {
      await accountService.reorderAccounts(moves);
      const renamed = moves.find((m) => m.id === id)?.name;
      onLog(renamed && renamed !== moved.name ? `Moved "${moved.name}" under "${renamed.slice(0, renamed.lastIndexOf(":"))}"` : `Moved "${moved.name}" next to "${target?.name ?? ""}"`);
    }, "Could not move this account");
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      <label className="flex w-fit items-center gap-2 text-sm text-[var(--color-text-global)]">
        <Checkbox checked={renumberSubaccounts} onChange={(event) => setRenumberSubaccounts(event.target.checked)} aria-label="Auto-update subaccount numbers" />
        Auto-update subaccount numbers
      </label>
      {groups.map((group) => {
        const closed = collapsed.has(group.key);
        return (
          <section key={group.key} aria-label={group.label} className="rounded-lg border border-[var(--color-container-border-secondary)] px-6 py-5">
            <button
              type="button"
              aria-expanded={!closed}
              onClick={() => setCollapsed((current) => { const next = new Set(current); if (next.has(group.key)) next.delete(group.key); else next.add(group.key); return next; })}
              className="flex items-center gap-3 text-2xl font-semibold text-[var(--color-text-global)]"
            >
              {closed ? <ChevronRight className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
              {group.label} ({group.rows.length})
            </button>
            {closed ? null : (
              <div className="mt-4">
                <div className="grid items-center gap-3 px-2 pb-2 text-sm font-semibold text-[var(--color-text-global)]" style={{ gridTemplateColumns: template }}>
                  <span>Number</span>
                  <span className="pl-7">Account name</span>
                  <span>Account type</span>
                  <span>Detail type</span>
                  {columns.includes("description") ? <span>Description</span> : null}
                  {columns.includes("balance") ? <span className="text-right">QuickBooks balance</span> : null}
                  {columns.includes("bank") ? <span className="text-right">Bank balance</span> : null}
                  <span>Lock</span>
                  <span className="text-center">Actions</span>
                </div>
                {group.rows.map(({ account, depth }) => {
                  const locked = Boolean(account.locked);
                  const busy = busyId === account.id;
                  const typeKey = accountTypeKeyForCategory(account.category);
                  const details = DETAIL_TYPES_BY_ACCOUNT_TYPE[typeKey] ?? [];
                  const detailOptions = [...new Set([...(account.subtype ? [account.subtype] : []), ...details])].map((d) => ({ value: d, label: d }));
                  const showLine = over?.id === account.id && dragId !== account.id;
                  return (
                    <div
                      key={account.id}
                      data-account-id={account.id}
                      onDragOver={(event) => {
                        if (!dragId) return;
                        event.preventDefault();
                        const box = event.currentTarget.getBoundingClientRect();
                        setOver({ id: account.id, place: event.clientY < box.top + box.height / 2 ? "before" : "after" });
                      }}
                      onDragLeave={() => setOver((current) => (current?.id === account.id ? null : current))}
                      onDrop={(event) => {
                        event.preventDefault();
                        void drop(group.accounts, account.id, over?.id === account.id ? over.place : "after");
                      }}
                      className={`grid items-center gap-3 rounded px-2 py-1.5 hover:bg-[var(--color-table-row-hover)] ${dragId === account.id ? "opacity-40" : ""} ${showLine ? (over?.place === "before" ? "border-t-2 border-t-[var(--color-qbo-green)]" : "border-b-2 border-b-[var(--color-qbo-green)]") : ""}`}
                      style={{ gridTemplateColumns: template }}
                    >
                      <InputField
                        aria-label={`Account number for ${account.name}`}
                        value={drafts[`n:${account.id}`] ?? account.code}
                        maxLength={20}
                        disabled={locked || busy}
                        onChange={(event) => setDrafts((current) => ({ ...current, [`n:${account.id}`]: event.target.value }))}
                        onBlur={() => void saveNumber(account)}
                        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                      />
                      <div className="flex items-center gap-1" style={{ paddingLeft: `${depth * 1.5}rem` }}>
                        <span
                          draggable={!busy}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", account.id);
                            setDragId(account.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setOver(null);
                          }}
                          title={depth === 0 ? "Drag to change this account's position among the parent accounts" : "Drag to change its position, or onto another parent account to move it there"}
                          aria-label={`Drag ${account.name}`}
                          className="cursor-grab text-[var(--color-icon-secondary)] active:cursor-grabbing"
                        >
                          <GripVertical className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <InputField
                          aria-label={`Account name for ${account.name}`}
                          value={drafts[account.id] ?? (depth === 0 ? account.name : leafOf(account.name))}
                          disabled={locked || busy}
                          onChange={(event) => setDrafts((current) => ({ ...current, [account.id]: event.target.value }))}
                          onBlur={() => void saveName(account)}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                        />
                      </div>
                      <span title={typeChangeBlocker(account) ?? undefined} className="block"><Select value={account.category} onChange={(value) => void saveType(account, value)} options={typeChoices(account.category).map((c) => ({ value: c, label: ACCOUNT_CATEGORY_LABELS[c] }))} disabled={busy || typeChangeBlocker(account) !== null} allowCustomValue={false} placeholder="Account type" /></span>
                      <Select value={account.subtype ?? ""} onChange={(value) => void saveDetail(account, value)} options={detailOptions} disabled={locked || busy} allowCustomValue={false} placeholder="Detail type" />
                      {columns.includes("description") ? (
                        <InputField
                          aria-label={`Description for ${account.name}`}
                          value={drafts[`d:${account.id}`] ?? account.description ?? ""}
                          disabled={busy}
                          onChange={(event) => setDrafts((current) => ({ ...current, [`d:${account.id}`]: event.target.value }))}
                          onBlur={() => void saveDescription(account)}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                        />
                      ) : null}
                      {columns.includes("balance") ? <span className="text-right text-sm">{money(account.currentBalance)}</span> : null}
                      {columns.includes("bank") ? <span className="text-right text-sm text-[var(--color-text-disabled)]">--</span> : null}
                      <div role="group" aria-label={`Lock ${account.name}`} className="inline-flex w-fit rounded-full bg-[var(--color-divider-tertiary)] p-0.5">
                        <button type="button" aria-pressed={!locked} title="Unlocked" disabled={busy} onClick={() => void setLocked(account, false)} className={`flex h-7 w-9 items-center justify-center rounded-full ${!locked ? "bg-[var(--color-container-background-primary)] shadow" : ""}`}>
                          <LockOpen className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" aria-pressed={locked} title="Locked: this account can't be renamed or deleted until you unlock it" disabled={busy} onClick={() => void setLocked(account, true)} className={`flex h-7 w-9 items-center justify-center rounded-full ${locked ? "bg-[var(--color-container-background-primary)] shadow" : ""}`}>
                          <Lock className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex items-center justify-center gap-3 text-[var(--color-icon-secondary)]">
                        <button type="button" aria-label="Add account" title="Add account" onClick={onAdd} className="rounded p-1 hover:bg-[var(--color-table-row-hover)]">
                          <Plus className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button type="button" aria-label="Add sub-account" title="Add sub-account" onClick={() => onAddSubaccount(account)} className="rounded p-1 hover:bg-[var(--color-table-row-hover)]">
                          <ListTree className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button type="button" aria-label="Delete account" title={locked ? "Unlock this account to delete it" : "Delete account"} disabled={locked || busy} onClick={() => void remove(account)} className="rounded p-1 hover:bg-[var(--color-table-row-hover)] disabled:cursor-not-allowed disabled:opacity-40">
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {group.rows.length === 0 ? <p className="px-2 py-4 text-sm">No accounts yet.</p> : null}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** QBO's edit-mode "Settings" panel: which columns the edit view shows. */
export function ChartEditSettingsPanel({ open, columns, onChange, onClose }: { open: boolean; columns: EditColumn[]; onChange: (columns: EditColumn[]) => void; onClose: () => void }) {
  if (!open) return null;
  const toggle = (column: EditColumn) => onChange(columns.includes(column) ? columns.filter((c) => c !== column) : [...columns, column]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside role="dialog" aria-label="Settings" onClick={(event) => event.stopPropagation()} className="h-full w-[min(560px,100vw)] overflow-y-auto bg-[var(--color-container-background-primary)] px-8 py-6 shadow-xl">
        <div className="relative mb-10 text-center text-lg text-[var(--color-text-global)]">
          Settings
          <button type="button" aria-label="Close" onClick={onClose} className="absolute right-0 top-0 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <h3 className="mb-4 text-base font-semibold text-[var(--color-text-global)]">Columns</h3>
        <div className="flex flex-col gap-4 text-lg">
          {["Account name", "Account type", "Detail type"].map((label) => (
            <label key={label} className="flex items-center gap-3 text-[var(--color-text-disabled)]">
              <Checkbox checked disabled readOnly aria-label={label} />
              {label}
            </label>
          ))}
          {(Object.keys(EDIT_COLUMN_LABELS) as EditColumn[]).map((column) => (
            <label key={column} className="flex items-center gap-3 text-[var(--color-text-global)]">
              <Checkbox checked={columns.includes(column)} onChange={() => toggle(column)} aria-label={EDIT_COLUMN_LABELS[column]} />
              {EDIT_COLUMN_LABELS[column]}
            </label>
          ))}
        </div>
      </aside>
    </div>
  );
}
