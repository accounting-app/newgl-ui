import { contactExtraFormFrom, contactExtraInput, contactExtraPatch, emptyContactExtraForm, type ContactExtraForm } from "@/lib/contacts/contact-extra-form";
import { VENDOR_TEXT_KEYS, type CreateVendorInput, type UpdateVendorInput, type Vendor, type VendorTerms } from "@/lib/services/vendors-service";

// The Add / Edit vendor panel's fields as the user sees them (all text), and how they map to
// the API. Only the name is required; an emptied field is sent as null so the server clears it.

export type VendorForm = ContactExtraForm & {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  taxId: string;
  defaultExpenseAccountId: string;
  title: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  cc: string;
  bcc: string;
  mobile: string;
  fax: string;
  other: string;
  website: string;
  printName: string;
  street1: string;
  street2: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  notes: string;
  accountNo: string;
  terms: VendorTerms | "";
  achRouting: string;
  /** What was typed this time; the saved account number is never read back (only its last four digits). */
  achAccountNumber: string;
  is1099Contractor: boolean;
};

export function emptyVendorForm(): VendorForm {
  return {
    ...emptyContactExtraForm(),
    name: "", companyName: "", email: "", phone: "", taxId: "", defaultExpenseAccountId: "", title: "", firstName: "", middleName: "", lastName: "", suffix: "",
    cc: "", bcc: "", mobile: "", fax: "", other: "", website: "", printName: "", street1: "", street2: "", city: "", state: "", zip: "", country: "",
    notes: "", accountNo: "", terms: "", achRouting: "", achAccountNumber: "", is1099Contractor: false
  };
}

export function vendorFormFromVendor(vendor: Vendor): VendorForm {
  const form = emptyVendorForm();
  form.name = vendor.name;
  for (const key of VENDOR_TEXT_KEYS) form[key] = vendor[key] ?? "";
  // A vendor saved before the address had parts only has the one line: start the street from it.
  if (!vendor.street1 && !vendor.city && !vendor.state && !vendor.zip && !vendor.country && vendor.address) form.street1 = vendor.address;
  form.terms = vendor.terms ?? "";
  form.achRouting = vendor.achRouting ?? "";
  form.is1099Contractor = vendor.is1099Contractor;
  Object.assign(form, contactExtraFormFrom(vendor));
  return form;
}

const clean = (value: string) => value.trim();

/** The body for a new vendor: only what was filled in. */
export function vendorInputFromForm(form: VendorForm): CreateVendorInput {
  const input: CreateVendorInput = { name: clean(form.name), is1099Contractor: form.is1099Contractor };
  for (const key of VENDOR_TEXT_KEYS) if (clean(form[key]) !== "") input[key] = clean(form[key]);
  if (form.terms) input.terms = form.terms;
  if (clean(form.achRouting) !== "") input.achRouting = clean(form.achRouting);
  if (clean(form.achAccountNumber) !== "") input.achAccountNumber = clean(form.achAccountNumber).replace(/\s|-/g, "");
  return { ...input, ...contactExtraInput(form) };
}

/** The body for an edit: only what changed, with emptied fields as null. */
export function vendorPatchFromForm(vendor: Vendor, form: VendorForm): UpdateVendorInput {
  const original = vendorFormFromVendor(vendor);
  const patch: UpdateVendorInput = {};
  if (clean(form.name) !== vendor.name) patch.name = clean(form.name);
  for (const key of VENDOR_TEXT_KEYS) {
    if (clean(form[key]) !== clean(original[key])) patch[key] = clean(form[key]) === "" ? null : clean(form[key]);
  }
  if (form.terms !== original.terms) patch.terms = form.terms === "" ? null : form.terms;
  if (clean(form.achRouting) !== clean(original.achRouting)) patch.achRouting = clean(form.achRouting) === "" ? null : clean(form.achRouting);
  if (clean(form.achAccountNumber) !== "") patch.achAccountNumber = clean(form.achAccountNumber).replace(/\s|-/g, "");
  if (form.is1099Contractor !== original.is1099Contractor) patch.is1099Contractor = form.is1099Contractor;
  return { ...patch, ...contactExtraPatch(original, form) };
}
