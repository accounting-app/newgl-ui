// Vendors, customers and employees are read by several hooks on one screen (the page
// and the "add payee" helpers). When one of them adds a record, the others hear about
// it here and reload, so the page shows the new names without a refresh.
export const CONTACTS_CHANGED_EVENT = "newgl:contacts-changed";

export function announceContactsChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CONTACTS_CHANGED_EVENT));
}
