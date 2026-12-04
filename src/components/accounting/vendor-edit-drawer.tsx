"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Contact, FileText, Info, Landmark, MapPin, SquarePen, Wrench, X } from "lucide-react";
import { ContactAttachments } from "@/components/accounting/contact-attachments";
import { CustomFieldsSection } from "@/components/accounting/custom-fields-section";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BILL_TERMS } from "@/lib/accounting/bill-terms";
import { OPENING_BALANCE_LOCKED_NOTE } from "@/lib/contacts/opening-balance-lock";
import { accountNumberError, maskedAccount, routingNumberError } from "@/lib/contacts/ach-info";
import { composeAddress } from "@/lib/contacts/contact-extras";
import type { CreateVendorInput, UpdateVendorInput, Vendor } from "@/lib/services/vendors-service";
import { emptyVendorForm, vendorFormFromVendor, vendorInputFromForm, vendorPatchFromForm, type VendorForm } from "@/lib/vendors/vendor-form";
import { localTodayIso } from "@/shared/utils/date";

/** QBO offers the display name as a list built from what is typed in the name fields. */
function displayNameChoices(form: VendorForm): string[] {
  const join = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(" ");
  const person = join(form.firstName, form.middleName, form.lastName);
  const choices = [form.companyName, join(form.title, form.firstName, form.middleName, form.lastName, form.suffix), person, join(form.lastName, form.firstName), join(form.firstName, form.lastName)];
  return [...new Set(choices.map((c) => c.trim()).filter(Boolean))];
}

// QBO's "Vendor" panel for both Add and Edit: one scrolling panel with five sections and a
// shortcut icon for each. Every field is saved on the vendor (see newgl-api's vendors route).
// The only required field is the display name.

type SectionId = "contact" | "address" | "notes" | "ach" | "additional" | "custom";
export type VendorEditSection = SectionId;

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

export function VendorEditDrawer({
  vendor,
  expenseAccountOptions,
  openingBalanceLocked = false,
  initialSection,
  initialValues,
  onSave,
  onClose
}: {
  /** The vendor being edited; leave out to add a new one. */
  vendor?: Vendor;
  expenseAccountOptions: { value: string; label: string }[];
  /** QuickBooks greys the opening balance out once the vendor has one or has other transactions. */
  openingBalanceLocked?: boolean;
  /** Scrolls straight to this section when the panel opens (e.g. "ach" from "Add payment info"). */
  initialSection?: SectionId;
  /** For a new vendor: fields to start with (Copy Info To Vendor). */
  initialValues?: Partial<VendorForm>;
  /** Called with the body to create (no vendor) or the changed fields to update (a vendor). */
  onSave: (body: CreateVendorInput | UpdateVendorInput) => Promise<void>;
  onClose: () => void;
}) {
  const isNew = !vendor;
  const [form, setForm] = useState<VendorForm>(() => (vendor ? vendorFormFromVendor(vendor) : { ...emptyVendorForm(), ...initialValues }));
  const [showTaxId, setShowTaxId] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refs = useRef<Partial<Record<SectionId, HTMLElement | null>>>({});
  const set = (key: keyof VendorForm) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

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
  const preview = composeAddress(form);
  const accountError = accountNumberError(form.achAccountNumber);
  const routingError = routingNumberError(form.achRouting);
  const renamed = Boolean(vendor) && form.name.trim() !== "" && form.name.trim() !== vendor?.name;
  const hasPaymentInfo = Boolean(vendor?.achAccountLast4 || vendor?.achRouting);
  const invalid = form.name.trim() === "" || Boolean(accountError) || Boolean(routingError);

  async function save() {
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(vendor ? vendorPatchFromForm(vendor, form) : vendorInputFromForm(form));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this vendor.");
    } finally {
      setSaving(false);
    }
  }

  const shortcut = "flex h-10 w-10 items-center justify-center rounded-md border border-[var(--color-divider-tertiary)] text-[var(--color-icon-secondary)] shadow-sm hover:text-[var(--color-text-global)]";

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div role="dialog" aria-label="Vendor" className="relative flex h-full w-[min(780px,100vw)] flex-col bg-[var(--color-container-background-primary)] shadow-xl">
        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="text-2xl text-[var(--color-text-global)]">Vendor</h2>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Name and contact" title="Name and contact" onClick={() => jump("contact")} className={shortcut}><Contact className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Address" title="Address" onClick={() => jump("address")} className={shortcut}><MapPin className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Notes and attachments" title="Notes and attachments" onClick={() => jump("notes")} className={shortcut}><SquarePen className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Bill Pay ACH info" title="Bill Pay ACH info" onClick={() => jump("ach")} className={shortcut}><Landmark className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Additional info" title="Additional info" onClick={() => jump("additional")} className={shortcut}><FileText className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" aria-label="Close" onClick={onClose} className="ml-2 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]"><X className="h-6 w-6" aria-hidden="true" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <Section id="contact" refs={refs} icon={<Contact className="h-6 w-6" aria-hidden="true" />} title="Name and contact">
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Company name" value={form.companyName} onChange={set("companyName")} />
              <Select
                label="Vendor display name *"
                value={form.name}
                onChange={(value) => setForm((c) => ({ ...c, name: value }))}
                options={displayNameChoices(form).map((choice) => ({ value: choice, label: choice }))}
                placeholder=""
                allowCustomValue
              />
            </div>
            {renamed ? (
              <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">
                Transactions already entered under &quot;{vendor?.name}&quot; keep that name, so they won&apos;t count toward this vendor&apos;s balance or list.
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-5 gap-4">
              <InputField label="Title" value={form.title} onChange={set("title")} />
              <InputField label="First name" value={form.firstName} onChange={set("firstName")} />
              <InputField label="Middle name" value={form.middleName} onChange={set("middleName")} />
              <InputField label="Last name" value={form.lastName} onChange={set("lastName")} />
              <InputField label="Suffix" value={form.suffix} onChange={set("suffix")} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <InputField label="Email" type="email" value={form.email} onChange={set("email")} />
              <InputField label="Phone number" value={form.phone} onChange={set("phone")} />
            </div>
            <p className="mt-1 text-sm text-[var(--color-icon-secondary)]">In Bill Pay, this email is used to get payments.</p>
            <div className="mt-4 grid grid-cols-2 gap-4">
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
          </Section>

          <Section id="address" refs={refs} icon={<MapPin className="h-6 w-6" aria-hidden="true" />} title="Address">
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Street address 1" value={form.street1} onChange={set("street1")} />
              <InputField label="Street address 2" value={form.street2} onChange={set("street2")} />
              <InputField label="City" value={form.city} onChange={set("city")} />
              <InputField label="State" value={form.state} onChange={set("state")} />
              <InputField label="ZIP code" value={form.zip} onChange={set("zip")} />
              <InputField label="Country" value={form.country} onChange={set("country")} />
            </div>
            <button type="button" onClick={() => setShowPreview((v) => !v)} className="mt-4 block text-base text-[var(--color-link-action)] hover:underline">Preview address</button>
            {showPreview ? <p className="mt-2 text-base text-[var(--color-text-global)]">{preview ?? "No address entered yet."}</p> : null}
          </Section>

          <Section id="notes" refs={refs} icon={<SquarePen className="h-6 w-6" aria-hidden="true" />} title="Notes and attachments">
            <Textarea label="Notes" rows={4} value={form.notes} onChange={set("notes")} />
            <p className="mb-1 mt-4 text-sm text-[var(--color-text-primary)]">Attachments</p>
            {vendor ? (
              <ContactAttachments vendorId={vendor.id} />
            ) : (
              <p className="rounded-lg border border-dashed border-[var(--color-divider-tertiary)] px-4 py-6 text-center text-sm text-[var(--color-text-disabled)]">Save the vendor first, then add attachments.</p>
            )}
          </Section>

          <Section id="ach" refs={refs} icon={<Landmark className="h-6 w-6" aria-hidden="true" />} title="Bill Pay ACH info">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <InputField
                  label="Bank account number"
                  inputMode="numeric"
                  autoComplete="off"
                  value={form.achAccountNumber}
                  onChange={set("achAccountNumber")}
                  placeholder={vendor?.achAccountLast4 ? maskedAccount(vendor.achAccountLast4) : undefined}
                />
                <p className={`mt-1 text-sm ${accountError ? "text-[var(--color-negative)]" : "text-[var(--color-icon-secondary)]"}`}>{accountError ?? "Bank account number is 5-17 digits."}</p>
              </div>
              <div>
                <InputField label="Routing number" inputMode="numeric" autoComplete="off" value={form.achRouting} onChange={set("achRouting")} />
                <p className={`mt-1 text-sm ${routingError ? "text-[var(--color-negative)]" : "text-[var(--color-icon-secondary)]"}`}>{routingError ?? "Routing number is 9 digits."}</p>
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 text-sm text-[var(--color-text-primary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Check the payment info. Payments sent to the wrong recipient may not be recoverable.
            </p>
            <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">
              Bill Pay isn&apos;t connected yet, so no payment is sent. Only the last four digits of the account number are kept, never the whole number.
              {vendor?.achAccountLast4 ? ` On file: ${maskedAccount(vendor.achAccountLast4)}. Type a new number to replace it.` : ""}
            </p>
            {hasPaymentInfo ? (
              <button
                type="button"
                onClick={async () => {
                  if (!vendor) return;
                  setError(null);
                  try {
                    // Clearing is saved at once: routing and the account number's last four digits are removed.
                    await onSave({ achRouting: null, achAccountNumber: null });
                    setForm((c) => ({ ...c, achRouting: "", achAccountNumber: "" }));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not clear the payment info.");
                  }
                }}
                className="mt-2 text-sm text-[var(--color-link-action)] hover:underline"
              >
                Clear payment info
              </button>
            ) : null}
          </Section>

          <Section id="additional" refs={refs} icon={<FileText className="h-6 w-6" aria-hidden="true" />} title="Additional info">
            <p className="mb-2 text-base font-semibold text-[var(--color-text-global)]">Sales tax</p>
            <div className="w-1/2">
              <InputField label="Business ID No. / Social Security No." type={showTaxId ? "text" : "password"} autoComplete="off" value={form.taxId} onChange={set("taxId")} />
              <button type="button" onClick={() => setShowTaxId((v) => !v)} className="mt-3 text-base text-[var(--color-link-action)] hover:underline">{showTaxId ? "Hide Business ID" : "View/Edit Business ID"}</button>
            </div>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Expense rates</p>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Payments</p>
            <div className="grid grid-cols-2 gap-4">
              <Select label="Terms" value={form.terms} onChange={(value) => setForm((c) => ({ ...c, terms: value as VendorForm["terms"] }))} options={[{ value: "", label: "None" }, ...BILL_TERMS.map((t) => ({ value: t.value, label: t.label }))]} placeholder="" allowCustomValue={false} />
              <InputField label="Account no." value={form.accountNo} onChange={set("accountNo")} />
            </div>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Accounting</p>
            <Select label="Default expense category" value={form.defaultExpenseAccountId} onChange={(value) => setForm((c) => ({ ...c, defaultExpenseAccountId: value }))} options={[{ value: "", label: "None" }, ...expenseAccountOptions]} placeholder="Choose account" allowCustomValue={false} />
            <p className="mb-2 mt-6 flex items-center gap-2 text-base font-semibold text-[var(--color-text-global)]">Opening balance <span title="The amount you owed this vendor when you started. It is posted to Accounts Payable against Opening Balance Equity." className="cursor-help text-[var(--color-icon-secondary)]"><Info className="h-4 w-4" aria-hidden="true" /></span></p>
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Opening balance" type="number" min="0" step="0.01" value={form.openingBalance} onChange={set("openingBalance")} disabled={openingBalanceLocked} />
              <InputField label="As of" type="date" value={form.openingBalanceDate || localTodayIso()} onChange={set("openingBalanceDate")} disabled={openingBalanceLocked} />
            </div>
            <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">What you already owed the vendor when you started. It is posted to Accounts Payable against Opening Balance Equity. QuickBooks recommends leaving this blank and entering the unpaid bills instead.</p>
            {openingBalanceLocked ? <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">{OPENING_BALANCE_LOCKED_NOTE}</p> : null}
          </Section>

          <Section id="custom" refs={refs} icon={<Wrench className="h-6 w-6" aria-hidden="true" />} title="Custom fields">
            <CustomFieldsSection kind="VENDOR" values={form.customValues} onChange={(customValues) => setForm((c) => ({ ...c, customValues }))} />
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
