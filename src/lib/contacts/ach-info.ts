// Bill Pay bank details for a vendor, as the Edit panel collects them. Only the last four digits
// of the account number are kept, never the whole number; the routing number is public bank data.

const digits = (value: string) => value.replace(/\D/g, "");

/** An error message, or null when the value is empty (nothing to save) or valid. */
export function accountNumberError(value: string): string | null {
  const d = digits(value);
  if (value.trim() === "") return null;
  return /^\d+$/.test(value.trim()) && d.length >= 5 && d.length <= 17 ? null : "Bank account number is 5-17 digits.";
}

export function routingNumberError(value: string): string | null {
  if (value.trim() === "") return null;
  return /^\d{9}$/.test(value.trim()) ? null : "Routing number is 9 digits.";
}

export function lastFour(value: string): string {
  return digits(value).slice(-4);
}

/** "•••• 1234" for display, or "" when nothing is on file. */
export function maskedAccount(last4?: string): string {
  return last4 ? `•••• ${last4}` : "";
}
