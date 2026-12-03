// "Copy Info To Customer" (on a vendor) and "Copy Info To Vendor" (on a customer) don't create anything:
// they keep the contact's details here for one page load, go to the other list, and open its New form
// already filled in. The user still has to press Save there.

export type CopiedContact = { name: string; companyName?: string; email?: string; phone?: string; address?: string };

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
