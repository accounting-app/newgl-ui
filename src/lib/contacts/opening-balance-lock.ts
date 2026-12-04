/**
 * QuickBooks greys out the opening balance when the customer or vendor already has one, or already has
 * another transaction such as an invoice or a bill. New contacts are never locked.
 */
export function openingBalanceLocked(contact: { openingBalance?: number } | undefined, hasOtherTransactions: boolean): boolean {
  if (!contact) return false;
  return Boolean(contact.openingBalance) || hasOtherTransactions;
}

export const OPENING_BALANCE_LOCKED_NOTE = "This opening balance can't be changed: the contact already has an opening balance or other transactions, such as an invoice or a bill.";
