import { contactExtraFormFrom, contactExtraInput, contactExtraPatch, emptyContactExtraForm, type ContactExtraForm } from "@/lib/contacts/contact-extra-form";
import { CUSTOMER_TEXT_KEYS, type CreateCustomerInput, type Customer, type CustomerDelivery, type CustomerTerms, type UpdateCustomerInput } from "@/lib/services/customers-service";

// The Add / Edit customer panel's fields as the user sees them (all text), and how they map to
// the API. Only the display name is required; an emptied field is sent as null so the server clears it.

type TextForm = { [K in (typeof CUSTOMER_TEXT_KEYS)[number]]: string };

export type CustomerForm = TextForm & ContactExtraForm & {
  name: string;
  isSubCustomer: boolean;
  parentCustomerId: string;
  billWithParent: boolean;
  emailMarketingConsent: boolean;
  taxExempt: boolean;
  shippingSameAsBilling: boolean;
  terms: CustomerTerms | "";
  deliveryOption: CustomerDelivery | "";
};

export function emptyCustomerForm(): CustomerForm {
  const text = Object.fromEntries(CUSTOMER_TEXT_KEYS.map((key) => [key, ""])) as TextForm;
  // QuickBooks starts invoices in English.
  return { ...text, ...emptyContactExtraForm(), language: "English", name: "", isSubCustomer: false, parentCustomerId: "", billWithParent: false, emailMarketingConsent: false, taxExempt: false, shippingSameAsBilling: true, terms: "", deliveryOption: "" };
}

export function customerFormFromCustomer(customer: Customer): CustomerForm {
  const form = emptyCustomerForm();
  form.name = customer.name;
  for (const key of CUSTOMER_TEXT_KEYS) form[key] = customer[key] ?? "";
  form.language = customer.language ?? "";
  // A customer saved before the address had parts only has the one line: start the street from it.
  if (!customer.street1 && !customer.city && !customer.state && !customer.zip && !customer.country && customer.address) form.street1 = customer.address;
  form.isSubCustomer = customer.isSubCustomer;
  form.parentCustomerId = customer.parentCustomerId ?? "";
  form.billWithParent = customer.billWithParent;
  form.emailMarketingConsent = customer.emailMarketingConsent;
  form.taxExempt = Boolean(customer.taxExempt);
  form.shippingSameAsBilling = customer.shippingSameAsBilling;
  form.terms = customer.terms ?? "";
  form.deliveryOption = customer.deliveryOption ?? "";
  Object.assign(form, contactExtraFormFrom(customer));
  return form;
}

const clean = (value: string) => value.trim();

/** The body for a new customer: only what was filled in. */
export function customerInputFromForm(form: CustomerForm): CreateCustomerInput {
  const input: CreateCustomerInput = { name: clean(form.name), shippingSameAsBilling: form.shippingSameAsBilling };
  for (const key of CUSTOMER_TEXT_KEYS) if (clean(form[key]) !== "") input[key] = clean(form[key]);
  // The shipping parts only matter when shipping differs from billing.
  if (form.shippingSameAsBilling) for (const key of CUSTOMER_TEXT_KEYS) if (key.startsWith("shipping")) delete input[key];
  if (form.isSubCustomer && form.parentCustomerId) {
    input.isSubCustomer = true;
    input.parentCustomerId = form.parentCustomerId;
    input.billWithParent = form.billWithParent;
  }
  if (form.emailMarketingConsent) input.emailMarketingConsent = true;
  if (form.taxExempt) input.taxExempt = true;
  if (form.terms) input.terms = form.terms;
  if (form.deliveryOption) input.deliveryOption = form.deliveryOption;
  return { ...input, ...contactExtraInput(form) };
}

/** The body for an edit: only what changed, with emptied fields as null. */
export function customerPatchFromForm(customer: Customer, form: CustomerForm): UpdateCustomerInput {
  const original = customerFormFromCustomer(customer);
  const patch: UpdateCustomerInput = {};
  if (clean(form.name) !== customer.name) patch.name = clean(form.name);
  for (const key of CUSTOMER_TEXT_KEYS) {
    if (clean(form[key]) !== clean(original[key])) patch[key] = clean(form[key]) === "" ? null : clean(form[key]);
  }
  if (form.shippingSameAsBilling !== original.shippingSameAsBilling) patch.shippingSameAsBilling = form.shippingSameAsBilling;
  if (form.isSubCustomer !== original.isSubCustomer || form.parentCustomerId !== original.parentCustomerId || form.billWithParent !== original.billWithParent) {
    patch.isSubCustomer = form.isSubCustomer;
    patch.parentCustomerId = form.isSubCustomer && form.parentCustomerId ? form.parentCustomerId : null;
    patch.billWithParent = form.isSubCustomer ? form.billWithParent : false;
  }
  if (form.emailMarketingConsent !== original.emailMarketingConsent) patch.emailMarketingConsent = form.emailMarketingConsent;
  if (form.taxExempt !== original.taxExempt) patch.taxExempt = form.taxExempt;
  if (form.terms !== original.terms) patch.terms = form.terms === "" ? null : form.terms;
  if (form.deliveryOption !== original.deliveryOption) patch.deliveryOption = form.deliveryOption === "" ? null : form.deliveryOption;
  return { ...patch, ...contactExtraPatch(original, form) };
}
