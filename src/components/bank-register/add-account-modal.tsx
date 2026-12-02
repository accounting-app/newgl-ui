"use client";

import { localTodayIso } from "@/shared/utils/date";
import { useEffect, useMemo, useState } from "react";
import { Info, Lock, Unlock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import type { SelectOption } from "@/components/ui/select";
import { Tooltip } from "@/components/ui/tooltip";
import { ACCOUNT_TYPE_BY_CATEGORY } from "@/lib/services/http-service-container";
import {
  ACCOUNT_TYPE_GROUPS,
  DETAIL_TYPES_BY_ACCOUNT_TYPE,
  accountTypeKeyForCategory,
  categoryForAccountType,
  splitAccountName,
  type AccountTypeKey
} from "@/constants/account-detail-types";
import type { Account } from "@/modules/accounting/domain/models";

const ACCOUNT_TYPE_OPTIONS: SelectOption[] = ACCOUNT_TYPE_GROUPS.flatMap((group) =>
  group.options.map((option) => ({
    value: option.key,
    label: option.label,
    group: group.groupLabel,
    description: option.description
  }))
);

/** Which statement the "New account preview" panel is titled after -- same split QBO's own form uses. */
const STATEMENT_BY_CHART_TYPE: Record<string, "Balance Sheet" | "Profit & Loss"> = {
  ASSET: "Balance Sheet",
  LIABILITY: "Balance Sheet",
  EQUITY: "Balance Sheet",
  REVENUE: "Profit & Loss",
  EXPENSE: "Profit & Loss"
};

/**
 * Account types QBO's own form never shows an Opening balance / As of for --
 * Accounts payable is populated by entering bills, not a manual balance, and
 * every Income/Expense type is a Profit & Loss (period) account, which has
 * no "opening balance" concept at all. Everything else (Bank, A/R, Fixed
 * Assets, Credit Card, Equity, ...) keeps showing it.
 */
const ACCOUNT_TYPES_WITHOUT_OPENING_BALANCE = new Set<AccountTypeKey>([
  "ACCOUNTS_PAYABLE",
  "INCOME",
  "OTHER_INCOME",
  "COST_OF_GOODS_SOLD",
  "EXPENSES",
  "OTHER_EXPENSE"
]);

function todayIso(): string {
  return localTodayIso();
}

function formatUsDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${m}/${d}/${y}` : iso;
}

type NewAccountInput = {
  name: string;
  category: Account["category"];
  subtype?: string;
  openingBalance?: number;
};

type UpdateAccountInput = {
  name: string;
  subtype?: string;
};

type AddAccountModalProps = {
  open: boolean;
  /** Full chart of accounts -- drives the subaccount parent picker and the live preview panel. */
  accounts: Account[];
  /**
   * Present -> the panel edits this account instead of creating a new one:
   * title becomes "Edit account", Account type locks to its existing
   * category (not editable server-side), Opening balance/As of hide (no
   * update path for those either), and the form pre-fills from its current
   * name/subtype/parent so unchecking/rechecking "Make this a subaccount"
   * can move it in or out of a parent.
   */
  editingAccount?: Account | null;
  /**
   * Creating a new account that starts pre-nested under a known parent
   * (the "Create subaccount" row action) -- pre-checks "Make this a
   * subaccount" and preselects `parent`, type/detail type included.
   * Ignored when `editingAccount` is set.
   */
  initialParentAccount?: Account | null;
  onClose: () => void;
  onSave: (input: NewAccountInput) => Promise<Account>;
  /** Required when `editingAccount` can be set. */
  onUpdate?: (accountId: string, input: UpdateAccountInput) => Promise<void>;
};

/**
 * The shared "New account" / "Edit account" side panel -- laid out
 * field-for-field like QuickBooks Online's own form (Account name, Account
 * type / Detail type, Make this a subaccount, Opening balance / As of,
 * Description, Lock account, and the live statement preview) -- everything
 * except QBO's "Video tutorials" link. Used both by the Register's "+ Add
 * new" account picker and Chart of Accounts' "New account" / "Edit" /
 * "Create subaccount" actions, so there's one add/edit account UI in the
 * app, not two different-looking ones depending on which screen you
 * started from.
 *
 * Functionally wired for now: name, account type, detail type, opening
 * balance, and the subaccount parent (prefixes "Parent:" onto the name,
 * this app's existing subaccount convention). The As of date, Description,
 * and Lock account are shown to match QBO but don't persist yet -- see the
 * standing "functionality later" note; `subtype` already stores the Detail
 * type verbatim regardless.
 */
export function AddAccountModal({
  open,
  accounts,
  editingAccount = null,
  initialParentAccount = null,
  onClose,
  onSave,
  onUpdate
}: AddAccountModalProps) {
  const isEditing = editingAccount !== null;

  const [name, setName] = useState("");
  // The preview list only picks up the typed name once the field is
  // committed (blur / Enter) -- matches QBO, which doesn't redraw the
  // statement preview on every keystroke.
  const [nameForPreview, setNameForPreview] = useState("");
  const [accountType, setAccountType] = useState<AccountTypeKey | "">("");
  const [subtype, setSubtype] = useState("");
  const [isSubaccount, setIsSubaccount] = useState(false);
  const [parentId, setParentId] = useState("");
  const [showOpeningInfo, setShowOpeningInfo] = useState(false);
  const [openingBalance, setOpeningBalance] = useState("");
  const [asOf, setAsOf] = useState(todayIso());
  const [description, setDescription] = useState("");
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setName("");
    setNameForPreview("");
    setAccountType("");
    setSubtype("");
    setIsSubaccount(false);
    setParentId("");
    setOpeningBalance("");
    setAsOf(todayIso());
    setDescription("");
    setLocked(false);
    setSaving(false);
    setError(null);
  }

  // Re-initializes every time the panel opens, from whichever of
  // editingAccount / initialParentAccount was passed (or neither, for a
  // plain blank "New account"). Runs on `open` rather than mount because
  // this one component instance is reused across every open/close cycle.
  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      const { parentName, leaf } = splitAccountName(editingAccount.name);
      const parent = parentName
        ? accounts.find((a) => a.name === parentName && a.category === editingAccount.category)
        : undefined;
      setName(parent ? leaf : editingAccount.name);
      setNameForPreview(parent ? leaf : editingAccount.name);
      setAccountType(accountTypeKeyForCategory(editingAccount.category));
      setSubtype(editingAccount.subtype ?? "");
      setIsSubaccount(Boolean(parent));
      setParentId(parent?.id ?? "");
      setOpeningBalance("");
      setAsOf(todayIso());
      setDescription("");
      setLocked(false);
      setError(null);
      return;
    }
    if (initialParentAccount) {
      setName("");
      setNameForPreview("");
      setAccountType(accountTypeKeyForCategory(initialParentAccount.category));
      setSubtype(initialParentAccount.subtype ?? "");
      setIsSubaccount(true);
      setParentId(initialParentAccount.id);
      setOpeningBalance("");
      setAsOf(todayIso());
      setDescription("");
      setLocked(false);
      setError(null);
      return;
    }
    resetForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingAccount, initialParentAccount]);

  const category = accountType ? categoryForAccountType(accountType) : null;
  const showsOpeningBalance =
    !isEditing && category !== null && !ACCOUNT_TYPES_WITHOUT_OPENING_BALANCE.has(accountType as AccountTypeKey);

  const detailTypeOptions: SelectOption[] = accountType
    ? DETAIL_TYPES_BY_ACCOUNT_TYPE[accountType].map((detailType) => ({ value: detailType, label: detailType }))
    : [];

  const sameCategoryAccounts = useMemo(
    () => (category ? accounts.filter((a) => a.category === category && a.status === "ACTIVE") : []),
    [accounts, category]
  );

  // A subaccount must share its parent's category and can't be its own
  // ancestor -- excludes the account being edited and anything already
  // nested under it (picking a descendant as parent would create a cycle).
  const parentOptions: SelectOption[] = sameCategoryAccounts
    .filter((a) => a.id !== editingAccount?.id && !(editingAccount && a.name.startsWith(`${editingAccount.name}:`)))
    .map((a) => ({ value: a.id, label: a.name }));

  const statementTitle = category ? STATEMENT_BY_CHART_TYPE[ACCOUNT_TYPE_BY_CATEGORY[category]] : "Balance Sheet";

  const previewRows = useMemo(() => {
    // Exclude the account being edited from the "existing" list -- its
    // pending (possibly renamed/reparented) state is the `isNew` row below.
    const rows = sameCategoryAccounts
      .filter((a) => a.id !== editingAccount?.id)
      .map((a) => ({ label: a.name, isNew: false }));
    // Only the typed account name creates a preview row -- picking a Detail
    // type must not add anything to the list.
    const pendingLeaf = nameForPreview.trim();
    if (pendingLeaf) {
      const parent = isSubaccount ? accounts.find((a) => a.id === parentId) : undefined;
      rows.push({ label: isSubaccount && parent ? `${parent.name}:${pendingLeaf}` : pendingLeaf, isNew: true });
    }
    return rows.sort((a, b) => a.label.localeCompare(b.label));
  }, [sameCategoryAccounts, nameForPreview, isSubaccount, parentId, accounts, editingAccount]);

  function handleClose() {
    resetForm();
    onClose();
  }

  function handleAccountTypeChange(value: string) {
    setAccountType(value as AccountTypeKey);
    // A Detail type / parent from the previous Account type wouldn't be one
    // of this one's options -- same reset QBO's own form does.
    setSubtype("");
    setParentId("");
    // Switching to a type that hides Opening balance (A/P, Income/Expense
    // types) drops whatever was typed there -- it'd otherwise be silently
    // submitted on Save despite the field no longer being visible.
    if (ACCOUNT_TYPES_WITHOUT_OPENING_BALANCE.has(value as AccountTypeKey)) {
      setOpeningBalance("");
    }
  }

  if (!open) return null;

  async function handleSave() {
    if (!name.trim()) {
      setError("Account name is required.");
      return;
    }
    if (!accountType) {
      setError("Account type is required.");
      return;
    }
    if (!isEditing && !subtype) {
      setError("Detail type is required.");
      return;
    }
    if (isSubaccount && !parentId) {
      setError("Pick the parent account this is a subaccount of.");
      return;
    }
    const parent = accounts.find((a) => a.id === parentId);
    const finalName = isSubaccount && parent ? `${parent.name}:${name.trim()}` : name.trim();
    setSaving(true);
    setError(null);
    try {
      if (isEditing && editingAccount) {
        if (!onUpdate) throw new Error("Editing isn't wired up here.");
        await onUpdate(editingAccount.id, { name: finalName, subtype: subtype || undefined });
      } else {
        const parsedBalance = Number(openingBalance);
        await onSave({
          name: finalName,
          category: categoryForAccountType(accountType),
          subtype,
          openingBalance: openingBalance.trim() && Number.isFinite(parsedBalance) ? parsedBalance : undefined
        });
      }
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${isEditing ? "update" : "create"} this account.`);
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex">
      <button type="button" aria-label="Close new account panel" onClick={handleClose} className="h-full flex-1 bg-black/40" />
      <aside className="flex h-screen w-[640px] max-w-full flex-col bg-[var(--color-container-background-primary)] text-[var(--color-text-primary)] shadow-2xl">
        <header className="relative border-b border-[var(--color-divider-tertiary)] px-6 py-4 text-center">
          <h2 className="text-lg font-semibold text-[var(--color-text-global)]">{isEditing ? "Edit account" : "New account"}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={handleClose}
            className="absolute right-5 top-1/2 -translate-y-1/2 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-5">
            <InputField
              label={isSubaccount ? "Account name* (under the parent below)" : "Account name*"}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => setNameForPreview(name)}
              onKeyDown={(event) => {
                if (event.key === "Enter") setNameForPreview(name);
              }}
            />

            <div className="flex gap-3">
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-1 text-xs text-[var(--color-icon-secondary)]">
                  <span>Account type*</span>
                  <Tooltip label="These are the major categories accounts fall under. You can see them in Reports as part of a balance sheet or profit & loss statement. Find out more">
                    <Info className="h-3.5 w-3.5 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                  </Tooltip>
                </div>
                <Select
                  value={accountType}
                  onChange={handleAccountTypeChange}
                  options={ACCOUNT_TYPE_OPTIONS}
                  placeholder="Select account type"
                  allowCustomValue={false}
                  showCheckmark
                  disabled={isEditing}
                />
                {isEditing ? (
                  <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">Account type can&apos;t be changed once created.</p>
                ) : null}
              </div>
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-1 text-xs text-[var(--color-icon-secondary)]">
                  <span>Detail type*</span>
                </div>
                <Select
                    value={subtype}
                    onChange={setSubtype}
                    options={detailTypeOptions}
                    placeholder="Select detail type"
                    allowCustomValue={false}
                    disabled={!accountType}
                  />
              </div>
            </div>

            <div className="space-y-3">
              <Checkbox
                label="Make this a subaccount"
                checked={isSubaccount}
                onChange={(event) => setIsSubaccount(event.target.checked)}
              />
              {isSubaccount ? (
                <Select
                  label="Parent account"
                  value={parentId}
                  onChange={setParentId}
                  options={parentOptions}
                  placeholder={category ? "Select parent account" : "Pick an account type first"}
                  allowCustomValue={false}
                  disabled={!category || parentOptions.length === 0}
                />
              ) : null}
            </div>

            {showsOpeningBalance ? (
              <div className="flex gap-3">
                <div className="flex-1">
                  <div className="mb-1 flex items-center gap-1 text-xs text-[var(--color-icon-secondary)]">
                    Opening balance
                    <Tooltip label="Your opening balance is the amount of money you opened this account with.">
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    </Tooltip>
                  </div>
                  <NumberField currency placeholder="0.00" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} />
                  <button type="button" aria-expanded={showOpeningInfo} onClick={() => setShowOpeningInfo((v) => !v)} className="mt-1 text-xs text-[var(--color-link-action)] hover:underline">
                    More info on opening balances
                  </button>
                  {showOpeningInfo ? (
                    <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">
                      The opening balance is what the account held on the &quot;As of&quot; date. For a bank or credit card account, use the balance on your statement for that date. We start tracking from that date, so you don&apos;t need to enter older transactions.
                    </p>
                  ) : null}
                </div>
                <div className="flex-1">
                  <InputField label="As of" type="date" value={asOf} onChange={(event) => setAsOf(event.target.value)} />
                  <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">
                    We&apos;ll start tracking from {formatUsDate(asOf)} onwards.
                  </p>
                </div>
              </div>
            ) : null}

            <InputField label="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>

          <hr className="my-5 border-[var(--color-divider-tertiary)]" />

          <div className="flex items-center gap-3">
            <span className="text-sm text-[var(--color-text-primary)] underline decoration-dotted underline-offset-4">Lock account</span>
            <div className="inline-flex rounded border border-[var(--color-input-border-primary)] bg-[var(--color-container-background-primary)] p-0.5">
              <button
                type="button"
                aria-label="Unlocked"
                aria-pressed={!locked}
                onClick={() => setLocked(false)}
                className={`rounded p-1.5 ${!locked ? "bg-[var(--color-action-passive-subtle-active)] text-[var(--color-text-global)]" : "text-[var(--color-icon-secondary)]"}`}
              >
                <Unlock className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Locked"
                aria-pressed={locked}
                onClick={() => setLocked(true)}
                className={`rounded p-1.5 ${locked ? "bg-[var(--color-action-passive-subtle-active)] text-[var(--color-text-global)]" : "text-[var(--color-icon-secondary)]"}`}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {category ? (
            <>
              <hr className="my-5 border-[var(--color-divider-tertiary)]" />

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--color-text-global)]">{statementTitle}</h3>
                  <span className="rounded bg-[var(--color-link-action)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    New account preview
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-icon-secondary)]">Active accounts as of {formatUsDate(todayIso())}</p>
                <div className="mt-3 border-t border-[var(--color-divider-tertiary)] pt-3">
                  {previewRows.length === 0 ? (
                    <p className="pl-4 text-sm text-[var(--color-icon-secondary)]">No accounts of this type yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {previewRows.map((row, index) => (
                        <li
                          key={`${row.label}-${index}`}
                          className={
                            row.isNew
                              ? "rounded-md border border-[var(--color-link-action)] bg-[rgba(0,95,158,0.08)] px-3 py-2 text-sm font-semibold text-[var(--color-link-action)]"
                              : "pl-4 text-sm text-[var(--color-text-primary)]"
                          }
                        >
                          {row.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          ) : null}

          {error ? <p className="mt-4 text-xs text-[var(--color-negative)]">{error}</p> : null}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-[var(--color-divider-tertiary)] px-6 py-3">
          <Button variant="secondary" onClick={handleClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : isEditing ? "Save changes" : "Save"}
          </Button>
        </footer>
      </aside>
    </div>
  );
}
