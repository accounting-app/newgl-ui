import type { Account } from "@/modules/accounting/domain/models";

type Category = Account["category"];

// The same groups the API allows (newgl-api account-service): inside a group the normal balance is the same, so nothing else changes.
const FAMILIES: Category[][] = [
  ["BANK", "OTHER_CURRENT_ASSET", "FIXED_ASSET"],
  ["CREDIT_CARD", "OTHER_CURRENT_LIABILITY", "LONG_TERM_LIABILITY"],
  ["INCOME", "OTHER_INCOME"],
  ["EXPENSE", "OTHER_EXPENSE"]
];

/** The account types an account can become, its own first; just its own when it can't change. */
export function typeChoices(category: Category): Category[] {
  const family = FAMILIES.find((f) => f.includes(category));
  return family ? [category, ...family.filter((c) => c !== category)] : [category];
}

/** Why an account's type can't be changed, or null when it can. */
export function typeChangeBlocker(account: Pick<Account, "name" | "category" | "locked">): string | null {
  if (account.name.includes(":")) return "Change the type of its parent account instead";
  if (account.locked) return "Unlock the account to change its type";
  if (typeChoices(account.category).length < 2) return "This account type can't change";
  return null;
}
