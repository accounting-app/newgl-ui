"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, LockOpen, ListTree, Plus, Trash2 } from "lucide-react";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { ACCOUNT_CATEGORY_LABELS } from "@/constants/ui";
import { accountTypeKeyForCategory, DETAIL_TYPES_BY_ACCOUNT_TYPE } from "@/constants/account-detail-types";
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

type Props = {
  accounts: Account[];
  accountService: AccountService;
  lockedIds: string[];
  onLockedChange: (ids: string[]) => void;
  onReload: () => Promise<void>;
  onAdd: () => void;
  onAddSubaccount: (parent: Account) => void;
  onLog: (description: string) => void;
};

export function ChartEditMode({ accounts, accountService, lockedIds, onLockedChange, onReload, onAdd, onAddSubaccount, onLog }: Props) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const groups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        rows: accounts
          .filter((a) => a.status !== "ARCHIVED" && group.categories.includes(a.category))
          .sort((a, b) => group.categories.indexOf(a.category) - group.categories.indexOf(b.category) || a.name.localeCompare(b.name))
      })),
    [accounts]
  );
  const isLocked = (account: Account) => lockedIds.includes(account.id);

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
    const next = (drafts[account.id] ?? account.name).trim();
    setDrafts((current) => {
      const { [account.id]: _dropped, ...rest } = current;
      return rest;
    });
    if (!next || next === account.name) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { name: next });
      onLog(`Renamed "${account.name}" to "${next}"`);
    }, "Could not rename this account");
  }

  async function saveDetail(account: Account, detail: string) {
    if (detail === (account.subtype ?? "")) return;
    await run(account, async () => {
      await accountService.updateAccount(account.id, { subtype: detail });
      onLog(`Changed the detail type of "${account.name}" to "${detail}"`);
    }, "Could not change the detail type");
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

  function toggleLock(account: Account, lock: boolean) {
    if (lock === isLocked(account)) return;
    onLockedChange(lock ? [...lockedIds, account.id] : lockedIds.filter((id) => id !== account.id));
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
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
                <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_110px_130px] items-center gap-3 px-2 pb-2 text-sm font-semibold text-[var(--color-text-global)]">
                  <span>Account name</span>
                  <span>Account type</span>
                  <span>Detail type</span>
                  <span>Lock</span>
                  <span className="text-center">Actions</span>
                </div>
                {group.rows.map((account) => {
                  const locked = isLocked(account);
                  const typeKey = accountTypeKeyForCategory(account.category);
                  const details = DETAIL_TYPES_BY_ACCOUNT_TYPE[typeKey] ?? [];
                  const detailOptions = [...new Set([...(account.subtype ? [account.subtype] : []), ...details])].map((d) => ({ value: d, label: d }));
                  return (
                    <div key={account.id} data-account-id={account.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_110px_130px] items-center gap-3 rounded px-2 py-1.5 hover:bg-[var(--color-table-row-hover)]">
                      <InputField
                        aria-label={`Account name for ${account.name}`}
                        value={drafts[account.id] ?? account.name}
                        disabled={locked || busyId === account.id}
                        onChange={(event) => setDrafts((current) => ({ ...current, [account.id]: event.target.value }))}
                        onBlur={() => void saveName(account)}
                        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                      />
                      <Select value={account.category} onChange={() => undefined} options={[{ value: account.category, label: ACCOUNT_CATEGORY_LABELS[account.category] }]} disabled allowCustomValue={false} placeholder="Account type" />
                      <Select value={account.subtype ?? ""} onChange={(value) => void saveDetail(account, value)} options={detailOptions} disabled={locked || busyId === account.id} allowCustomValue={false} placeholder="Detail type" />
                      <div role="group" aria-label={`Lock ${account.name}`} className="inline-flex w-fit rounded-full bg-[var(--color-divider-tertiary)] p-0.5">
                        <button type="button" aria-pressed={!locked} title="Unlocked" onClick={() => toggleLock(account, false)} className={`flex h-7 w-9 items-center justify-center rounded-full ${!locked ? "bg-[var(--color-container-background-primary)] shadow" : ""}`}>
                          <LockOpen className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" aria-pressed={locked} title="Locked: this account can't be renamed or deleted here" onClick={() => toggleLock(account, true)} className={`flex h-7 w-9 items-center justify-center rounded-full ${locked ? "bg-[var(--color-container-background-primary)] shadow" : ""}`}>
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
                        <button type="button" aria-label="Delete account" title={locked ? "Unlock this account to delete it" : "Delete account"} disabled={locked || busyId === account.id} onClick={() => void remove(account)} className="rounded p-1 hover:bg-[var(--color-table-row-hover)] disabled:cursor-not-allowed disabled:opacity-40">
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
