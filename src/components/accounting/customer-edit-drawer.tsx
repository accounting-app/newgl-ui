"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Contact, CreditCard, FileText, MapPin, MessageSquareText, ShieldCheck, SquarePen, Wrench, X } from "lucide-react";
import { ContactAttachments } from "@/components/accounting/contact-attachments";
import { OPENING_BALANCE_LOCKED_NOTE } from "@/lib/contacts/opening-balance-lock";
import { CustomFieldsSection } from "@/components/accounting/custom-fields-section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BILL_TERMS } from "@/lib/accounting/bill-terms";
import { composeAddress } from "@/lib/contacts/contact-extras";
import { customerFormFromCustomer, customerInputFromForm, customerPatchFromForm, emptyCustomerForm, type CustomerForm } from "@/lib/customers/customer-form";
import type { CreateCustomerInput, Customer, UpdateCustomerInput } from "@/lib/services/customers-service";
import { localTodayIso } from "@/shared/utils/date";

// QBO's "Customer" panel for both Add and Edit: one scrolling panel with seven sections and a
// shortcut icon for each. Every field is saved on the customer (see newgl-api's customers route).
// The only required field is the display name.

type SectionId = "contact" | "consent" | "address" | "notes" | "payments" | "additional" | "custom";
export type CustomerEditSection = SectionId;

const PAYMENT_METHODS = ["Cash", "Check", "Credit Card", "Debit Card", "Bank Transfer", "Other"];
const LANGUAGES = ["English", "Spanish", "French", "German", "Italian", "Portuguese", "Chinese (Simplified)", "Chinese (Traditional)", "Japanese", "Korean"];
const DELIVERY_OPTIONS = [
  { value: "", label: "None" },
  { value: "PRINT_LATER", label: "Print later" },
  { value: "SEND_LATER", label: "Send later" },
  { value: "NONE", label: "Don't send" }
];

function Section({ id, icon, title, children, refs }: { id: SectionId; icon: ReactNode; title: string; children: ReactNode; refs: React.MutableRefObject<Partial<Record<SectionId, HTMLElement | null>>> }) {
  const [open, setOpen] = useState(true);
  return (
    <section ref={(node) => { refs.current[id] = node; }} className="border-b border-[var(--color-divider-tertiary)] px-6 py-5">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <span className="flex items-center gap-3 text-lg font-semibold text-[var(--color-text-global)]">
          {icon}
          {title}
        </span>
        <ChevronUp className={`h-5 w-5 text-[var(--color-icon-secondary)] transition-transform ${open ? "" : "rotate-180"}`} aria-hidden="true" />
      </button>
      {open ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}

export function CustomerEditDrawer({
  customer,
  customers,
  initialSection,
  initialValues,
  openingBalanceLocked = false,
  onSave,
  onClose
}: {
  /** QuickBooks greys the opening balance out once the customer has one or has other transactions. */
  openingBalanceLocked?: boolean;
  /** The customer being edited; leave out to add a new one. */
  customer?: Customer;
  /** Every customer, for the "Parent customer" choice. */
  customers: Customer[];
  initialSection?: SectionId;
  /** For a new customer: fields to start with (Copy Info To Customer). */
  initialValues?: Partial<CustomerForm>;
  /** Called with the body to create (no customer) or the changed fields to update (a customer). */
  onSave: (body: CreateCustomerInput | UpdateCustomerInput) => Promise<void>;
  onClose: () => void;
}) {
  const isNew = !customer;
  const [form, setForm] = useState<CustomerForm>(() => (customer ? customerFormFromCustomer(customer) : { ...emptyCustomerForm(), ...initialValues }));
  const [showBillingPreview, setShowBillingPreview] = useState(false);
  const [showShippingPreview, setShowShippingPreview] = useState(false);
  const [showLines, setShowLines] = useState(Boolean(form.street2));
  const [showShipLines, setShowShipLines] = useState(Boolean(form.shippingStreet2));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refs = useRef<Partial<Record<SectionId, HTMLElement | null>>>({});
  const set = (key: keyof CustomerForm) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const flag = (key: keyof CustomerForm) => (event: { target: { checked: boolean } }) => setForm((current) => ({ ...current, [key]: event.target.checked }));

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  useEffect(() => {
    if (!initialSection) return;
    const timer = window.setTimeout(() => refs.current[initialSection]?.scrollIntoView({ block: "start" }), 50);
    return () => window.clearTimeout(timer);
  }, [initialSection]);

  const jump = (id: SectionId) => refs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  const billingPreview = composeAddress(form);
  const shippingPreview = composeAddress({ street1: form.shippingStreet1, street2: form.shippingStreet2, city: form.shippingCity, state: form.shippingState, zip: form.shippingZip, country: form.shippingCountry });
  const renamed = Boolean(customer) && form.name.trim() !== "" && form.name.trim() !== customer?.name;
  const parentOptions = customers.filter((c) => c.id !== customer?.id && c.status === "ACTIVE").map((c) => ({ value: c.id, label: c.name }));
  const hasEmail = form.email.trim() !== "";
  const needsParent = form.isSubCustomer && form.parentCustomerId === "";
  const invalid = form.name.trim() === "" || needsParent;

  async function save() {
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      // Consent can't stay on without an email.
      const next = hasEmail ? form : { ...form, emailMarketingConsent: false };
      await onSave(customer ? customerPatchFromForm(customer, next) : customerInputFromForm(next));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this customer.");
    } finally {
      setSaving(false);
    }
  }

  const shortcut = "flex h-10 w-10 items-center justify-center rounded-md border border-[var(--color-divider-tertiary)] text-[var(--color-icon-secondary)] shadow-sm hover:text-[var(--color-text-global)]";

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div role="dialog" aria-label="Customer" className="relative flex h-full w-[min(780px,100vw)] flex-col bg-[var(--color-container-background-primary)] shadow-xl">
        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="text-2xl text-[var(--color-text-global)]">Customer</h2>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Name and contact" title="Name and contact" onClick={() => jump("contact")} className={shortcut}><Contact className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Communication permissions" title="Communication permissions" onClick={() => jump("consent")} className={shortcut}><MessageSquareText className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Addresses" title="Addresses" onClick={() => jump("address")} className={shortcut}><MapPin className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Notes and attachments" title="Notes and attachments" onClick={() => jump("notes")} className={shortcut}><SquarePen className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Payments" title="Payments" onClick={() => jump("payments")} className={shortcut}><CreditCard className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Additional info" title="Additional info" onClick={() => jump("additional")} className={shortcut}><FileText className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Custom fields" title="Custom fields" onClick={() => jump("custom")} className={shortcut}><Wrench className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Close" onClick={onClose} className="ml-2 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]"><X className="h-6 w-6" aria-hidden="true" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <Section id="contact" refs={refs} icon={<Contact className="h-6 w-6" aria-hidden="true" />} title="Name and contact">
            <div className="grid grid-cols-5 gap-4">
              <InputField label="Title" value={form.title} onChange={set("title")} />
              <InputField label="First name" value={form.firstName} onChange={set("firstName")} />
              <InputField label="Middle name" value={form.middleName} onChange={set("middleName")} />
              <InputField label="Last name" value={form.lastName} onChange={set("lastName")} />
              <InputField label="Suffix" value={form.suffix} onChange={set("suffix")} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <InputField label="Company name" value={form.companyName} onChange={set("companyName")} />
              <InputField label="Customer display name *" value={form.name} onChange={set("name")} autoFocus={isNew} />
            </div>
            {renamed ? (
              <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">
                Transactions already entered under &quot;{customer?.name}&quot; keep that name, so they won&apos;t count toward this customer&apos;s balance or list.
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-4">
              <InputField label="Email" type="email" value={form.email} onChange={set("email")} />
              <InputField label="Phone number" value={form.phone} onChange={set("phone")} />
              <InputField label="Cc" value={form.cc} onChange={set("cc")} />
              <InputField label="Bcc" value={form.bcc} onChange={set("bcc")} />
              <InputField label="Mobile number" value={form.mobile} onChange={set("mobile")} />
              <InputField label="Fax" value={form.fax} onChange={set("fax")} />
              <InputField label="Other" value={form.other} onChange={set("other")} />
              <InputField label="Website" value={form.website} onChange={set("website")} />
            </div>
            <div className="mt-4">
              <InputField label="Name to print on checks" value={form.printName} onChange={set("printName")} placeholder={form.name} />
            </div>
            <div className="mt-4">
              <Checkbox label="Is a sub-customer" checked={form.isSubCustomer} onChange={(e) => setForm((c) => ({ ...c, isSubCustomer: e.target.checked, ...(e.target.checked ? {} : { parentCustomerId: "", billWithParent: false }) }))} />
            </div>
            {form.isSubCustomer ? (
              <div className="mt-3 grid grid-cols-2 gap-4">
                <Select label="Parent customer" value={form.parentCustomerId} onChange={(value) => setForm((c) => ({ ...c, parentCustomerId: value }))} options={parentOptions} placeholder="Choose a customer" allowCustomValue={false} />
                <div className="flex items-end pb-2">
                  <Checkbox label="Bill with parent" checked={form.billWithParent} onChange={flag("billWithParent")} />
                </div>
                {needsParent ? <p className="col-span-2 text-sm text-[var(--color-negative)]">Pick the parent customer.</p> : null}
              </div>
            ) : null}
          </Section>

          <Section id="consent" refs={refs} icon={<MessageSquareText className="h-6 w-6" aria-hidden="true" />} title="Communication permissions">
            {hasEmail ? (
              <Checkbox label="This customer has agreed to receive email marketing" checked={form.emailMarketingConsent} onChange={flag("emailMarketingConsent")} />
            ) : (
              <div className="flex flex-col items-center px-6 py-4 text-center">
                <ShieldCheck className="mb-2 h-8 w-8 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                <p className="text-lg font-semibold text-[var(--color-text-global)]">Enter an email to record customer consent.</p>
                <p className="mt-1 text-sm">If the customer has opted in to receive email marketing communications, acknowledge it here once you&apos;ve added an email.</p>
              </div>
            )}
          </Section>

          <Section id="address" refs={refs} icon={<MapPin className="h-6 w-6" aria-hidden="true" />} title="Addresses">
            <p className="mb-3 text-base font-semibold text-[var(--color-text-global)]">Billing address</p>
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Street address 1" value={form.street1} onChange={set("street1")} />
              {showLines ? <InputField label="Street address 2" value={form.street2} onChange={set("street2")} /> : <div />}
            </div>
            {!showLines ? (
              <button type="button" onClick={() => setShowLines(true)} className="mt-3 flex items-center gap-1 text-base text-[var(--color-text-primary)] hover:underline">
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                Add lines
              </button>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-4">
              <InputField label="City" value={form.city} onChange={set("city")} />
              <InputField label="State" value={form.state} onChange={set("state")} />
              <InputField label="ZIP code" value={form.zip} onChange={set("zip")} />
              <InputField label="Country" value={form.country} onChange={set("country")} />
            </div>
            <button type="button" onClick={() => setShowBillingPreview((v) => !v)} className="mt-4 block text-base text-[var(--color-link-action)] hover:underline">Preview address</button>
            {showBillingPreview ? <p className="mt-2 text-base text-[var(--color-text-global)]">{billingPreview ?? "No address entered yet."}</p> : null}

            <p className="mb-3 mt-8 text-base font-semibold text-[var(--color-text-global)]">Shipping address</p>
            <Checkbox label="Same as billing address" checked={form.shippingSameAsBilling} onChange={flag("shippingSameAsBilling")} />
            {!form.shippingSameAsBilling ? (
              <div className="mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <InputField label="Street address 1" value={form.shippingStreet1} onChange={set("shippingStreet1")} />
                  {showShipLines ? <InputField label="Street address 2" value={form.shippingStreet2} onChange={set("shippingStreet2")} /> : <div />}
                </div>
                {!showShipLines ? (
                  <button type="button" onClick={() => setShowShipLines(true)} className="mt-3 flex items-center gap-1 text-base text-[var(--color-text-primary)] hover:underline">
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    Add lines
                  </button>
                ) : null}
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <InputField label="City" value={form.shippingCity} onChange={set("shippingCity")} />
                  <InputField label="State" value={form.shippingState} onChange={set("shippingState")} />
                  <InputField label="ZIP code" value={form.shippingZip} onChange={set("shippingZip")} />
                  <InputField label="Country" value={form.shippingCountry} onChange={set("shippingCountry")} />
                </div>
                <button type="button" onClick={() => setShowShippingPreview((v) => !v)} className="mt-4 block text-base text-[var(--color-link-action)] hover:underline">Preview address</button>
                {showShippingPreview ? <p className="mt-2 text-base text-[var(--color-text-global)]">{shippingPreview ?? "No address entered yet."}</p> : null}
              </div>
            ) : null}
          </Section>

          <Section id="notes" refs={refs} icon={<SquarePen className="h-6 w-6" aria-hidden="true" />} title="Notes and attachments">
            <Textarea label="Notes" rows={4} value={form.notes} onChange={set("notes")} />
            <p className="mb-1 mt-4 text-sm text-[var(--color-text-primary)]">Attachments</p>
            {customer ? (
              <ContactAttachments customerId={customer.id} />
            ) : (
              <p className="rounded-lg border border-dashed border-[var(--color-divider-tertiary)] px-4 py-6 text-center text-sm text-[var(--color-text-disabled)]">Save the customer first, then add attachments.</p>
            )}
          </Section>

          <Section id="payments" refs={refs} icon={<CreditCard className="h-6 w-6" aria-hidden="true" />} title="Payments">
            <div className="grid grid-cols-2 gap-4">
              <Select label="Primary payment method" value={form.paymentMethod} onChange={(value) => setForm((c) => ({ ...c, paymentMethod: value }))} options={[{ value: "", label: "None" }, ...PAYMENT_METHODS.map((m) => ({ value: m, label: m }))]} placeholder="Select a primary payment method" allowCustomValue={false} />
              <Select label="Terms" value={form.terms} onChange={(value) => setForm((c) => ({ ...c, terms: value as CustomerForm["terms"] }))} options={[{ value: "", label: "None" }, ...BILL_TERMS.map((t) => ({ value: t.value, label: t.label }))]} placeholder="" allowCustomValue={false} />
              <Select label="Sales form delivery options" value={form.deliveryOption} onChange={(value) => setForm((c) => ({ ...c, deliveryOption: value as CustomerForm["deliveryOption"] }))} options={DELIVERY_OPTIONS} placeholder="" allowCustomValue={false} />
              <Select label="Language to use when you send invoices" value={form.language} onChange={(value) => setForm((c) => ({ ...c, language: value }))} options={LANGUAGES.map((l) => ({ value: l, label: l }))} placeholder="English" allowCustomValue={false} />
            </div>
            <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">These are saved on the customer and offered when you create a sales form; invoices don&apos;t use them automatically yet.</p>
          </Section>

          <Section id="additional" refs={refs} icon={<FileText className="h-6 w-6" aria-hidden="true" />} title="Additional info">
            <p className="mb-2 text-base font-semibold text-[var(--color-text-global)]">Sales tax</p>
            <div className="mb-3">
              <Checkbox label="This customer is tax exempt" checked={form.taxExempt} onChange={flag("taxExempt")} />
            </div>
            <div className="w-1/2">
              <InputField label="Exemption details" value={form.taxExemptionDetails} onChange={set("taxExemptionDetails")} />
            </div>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Opening balance</p>
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Opening balance" type="number" min="0" step="0.01" value={form.openingBalance} onChange={set("openingBalance")} disabled={openingBalanceLocked} />
              <InputField label="As of" type="date" value={form.openingBalanceDate || localTodayIso()} onChange={set("openingBalanceDate")} disabled={openingBalanceLocked} />
            </div>
            <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">What the customer already owed you when you started. It is posted to Accounts Receivable against Opening Balance Equity. QuickBooks recommends leaving this blank and entering the unpaid invoices instead.</p>
            {openingBalanceLocked ? <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">{OPENING_BALANCE_LOCKED_NOTE}</p> : null}
          </Section>

          <Section id="custom" refs={refs} icon={<Wrench className="h-6 w-6" aria-hidden="true" />} title="Custom fields">
            <CustomFieldsSection kind="CUSTOMER" values={form.customValues} onChange={(customValues) => setForm((c) => ({ ...c, customValues }))} />
          </Section>
        </div>

        {error ? (
          <p role="alert" className="border-t border-[var(--color-divider-tertiary)] px-6 py-3 text-sm text-[var(--color-negative)]">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--color-divider-tertiary)] px-6 py-4">
          <p className="text-xs text-[var(--color-icon-secondary)]">Only the display name is required.</p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving || invalid}>{saving ? "Saving..." : "Save"}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
