// "Copy Info To Customer" (on a vendor) and "Copy Info To Vendor" (on a customer) don't create anything:
// they keep the contact's details here for one page load, go to the other list, and open its New form
// already filled in. The user still has to press Save there.

// Vendors and customers share these text fields, so all of them travel (QuickBooks copies all the data).
export const SHARED_CONTACT_KEYS = [
  "companyName", "email", "phone", "title", "firstName", "middleName", "lastName", "suffix", "cc", "bcc", "mobile", "fax", "other", "website", "printName",
  "street1", "street2", "city", "state", "zip", "country", "notes"
] as const;
export type CopiedContact = { name: string; address?: string } & Partial<Record<(typeof SHARED_CONTACT_KEYS)[number], string>>;

/** Picks the shared fields out of a vendor or customer record. */
export function copiedContactFrom(source: { name: string; address?: string } & Partial<Record<(typeof SHARED_CONTACT_KEYS)[number], string | undefined>>): CopiedContact {
  const copy: CopiedContact = { name: source.name };
  for (const key of SHARED_CONTACT_KEYS) if (source[key]) copy[key] = source[key];
  // A record that only has the one-line address starts the street from it.
  if (!copy.street1 && !copy.city && !copy.state && !copy.zip && !copy.country && source.address) copy.street1 = source.address;
  return copy;
}

/** The copied fields as form values (empty text for the ones that weren't there). */
export function copiedContactValues(copied: CopiedContact): Record<string, string> {
  const values: Record<string, string> = { name: copied.name };
  for (const key of SHARED_CONTACT_KEYS) if (copied[key]) values[key] = copied[key] as string;
  return values;
}

const KEY = "newgl:copied-contact";

export function stashCopiedContact(contact: CopiedContact): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(contact));
  } catch {
    // nothing to carry over
  }
}

/** Returns the stashed contact and forgets it, so a refresh doesn't open the form again. */
export function takeCopiedContact(): CopiedContact | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return raw ? (JSON.parse(raw) as CopiedContact) : null;
  } catch {
    return null;
  }
}
