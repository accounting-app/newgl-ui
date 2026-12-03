// Contact details the vendor and customer records can't store yet (cc, bcc, fax,
// website, split address, terms, notes list ...). Kept in this browser only,
// per contact, until the API has fields for them.

export type NoteComment = { id: string; author: string; text: string; createdAt: string };

export type ContactNote = {
  id: string;
  title?: string;
  /** The note as cleaned HTML (see note-html). */
  body?: string;
  /** Older notes were plain text only. */
  text?: string;
  author?: string;
  createdAt: string;
  updatedAt?: string;
  starred?: boolean;
  comments?: NoteComment[];
};

export type ContactTask = {
  id: string;
  title: string;
  priority: "Low" | "Medium" | "High";
  assignedTo: string;
  /** yyyy-mm-dd, or empty for no due date. */
  dueDate: string;
  createdAt: string;
};

export type ContactExtras = {
  shipping?: string;
  notes?: string;
  title?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  printName?: string;
  cc?: string;
  bcc?: string;
  mobile?: string;
  fax?: string;
  other?: string;
  website?: string;
  street1?: string;
  street2?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  terms?: string;
  accountNo?: string;
  /** Bill Pay: only the last 4 digits of the bank account are kept (never the full number), plus the 9-digit routing number. */
  achAccountLast4?: string;
  achRouting?: string;
  noteList?: ContactNote[];
  taskList?: ContactTask[];
};

export const CONTACT_EXTRAS_KEY = "newgl:contact-extras:v1";

export function loadExtras(id: string): ContactExtras {
  try {
    return JSON.parse(window.localStorage.getItem(CONTACT_EXTRAS_KEY) ?? "{}")[id] ?? {};
  } catch {
    return {};
  }
}

export function saveExtras(id: string, extras: ContactExtras): void {
  try {
    const all = JSON.parse(window.localStorage.getItem(CONTACT_EXTRAS_KEY) ?? "{}");
    window.localStorage.setItem(CONTACT_EXTRAS_KEY, JSON.stringify({ ...all, [id]: extras }));
  } catch {
    // not persisted
  }
}

/** One line like QuickBooks shows it: "street, street 2, city, state zip, country". Empty parts are skipped. */
export function composeAddress(parts: Pick<ContactExtras, "street1" | "street2" | "city" | "state" | "zip" | "country">): string | undefined {
  const clean = (value?: string) => value?.trim() ?? "";
  const stateZip = [clean(parts.state), clean(parts.zip)].filter(Boolean).join(" ");
  const line = [clean(parts.street1), clean(parts.street2), clean(parts.city), stateZip, clean(parts.country)].filter(Boolean).join(", ");
  return line === "" ? undefined : line;
}
