import { BILL_TERMS } from "@/lib/accounting/bill-terms";
import { composeAddress, type ContactExtras } from "@/lib/contacts/contact-extras";

// What the "Add new payee" panel hands back, and how each profile type maps to the
// list it belongs in: Customer -> Customers, Vendor -> Vendors, Employee -> Employees.

export type PayeeKind = "CUSTOMER" | "VENDOR" | "EMPLOYEE";

export type PayeeDetails = {
  companyName?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  hireDate?: string;
  /** Things the records can't store yet; kept in this browser (see contact-extras). */
  extras?: ContactExtras;
};

export type PayeeOption = {
  id: string;
  name: string;
  kind: PayeeKind;
  details?: PayeeDetails;
};

export const PAYEE_LIST_LABEL: Record<PayeeKind, string> = { CUSTOMER: "Customers", VENDOR: "Vendors", EMPLOYEE: "Employees" };

const clean = (value?: string) => (value && value.trim() !== "" ? value.trim() : undefined);

/** The "Due on receipt / Net 30" label from the form, as the stored terms value. */
export function termsValueFromLabel(label?: string): string | undefined {
  return BILL_TERMS.find((t) => t.label === label)?.value;
}

type ContactForm = {
  companyName: string;
  email: string;
  phoneNumber: string;
  title: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  cc: string;
  bcc: string;
  mobileNumber: string;
  fax: string;
  other: string;
  website: string;
  nameOnChecks: string;
  street1: string;
  street2: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  notes: string;
  terms: string;
  accountNo?: string;
};

/** Details for a customer or vendor, from the panel's form. Empty values are left out. */
export function contactDetails(form: ContactForm, taxId?: string): PayeeDetails {
  const extras: ContactExtras = {
    title: clean(form.title),
    firstName: clean(form.firstName),
    middleName: clean(form.middleName),
    lastName: clean(form.lastName),
    suffix: clean(form.suffix),
    cc: clean(form.cc),
    bcc: clean(form.bcc),
    mobile: clean(form.mobileNumber),
    fax: clean(form.fax),
    other: clean(form.other),
    website: clean(form.website),
    printName: clean(form.nameOnChecks),
    street1: clean(form.street1),
    street2: clean(form.street2),
    city: clean(form.city),
    state: clean(form.state),
    zip: clean(form.zip),
    country: clean(form.country),
    notes: clean(form.notes),
    terms: termsValueFromLabel(form.terms),
    accountNo: clean(form.accountNo)
  };
  for (const key of Object.keys(extras) as (keyof ContactExtras)[]) if (extras[key] === undefined) delete extras[key];
  return {
    companyName: clean(form.companyName),
    email: clean(form.email),
    phone: clean(form.phoneNumber),
    address: composeAddress(extras),
    taxId: clean(taxId),
    extras: Object.keys(extras).length > 0 ? extras : undefined
  };
}
