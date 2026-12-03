"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Contact, FileText, Info, Landmark, MapPin, SquarePen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { VendorAttachments } from "@/components/accounting/vendor-attachments";
import { BILL_TERMS } from "@/lib/accounting/bill-terms";
import { accountNumberError, lastFour, maskedAccount, routingNumberError } from "@/lib/contacts/ach-info";
import { composeAddress, type ContactExtras } from "@/lib/contacts/contact-extras";
import type { UpdateVendorInput, Vendor } from "@/lib/services/vendors-service";
import { formatUsDate, localTodayIso } from "@/shared/utils/date";

// QBO's "Vendor" edit panel: one scrolling panel with five sections and a
// shortcut icon for each. What the vendor record can store goes to the vendor
// (name, company, email, phone, address, Business ID, default category, 1099);
// the rest is kept in this browser (see contact-extras).

type SectionId = "contact" | "address" | "notes" | "ach" | "additional";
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
  extras,
  expenseAccountOptions,
  initialSection,
  onSave,
  onClose
}: {
  vendor: Vendor;
  /** Scrolls straight to this section when the panel opens (e.g. "ach" from "Add payment info"). */
  initialSection?: SectionId;
  extras: ContactExtras;
  expenseAccountOptions: { value: string; label: string }[];
  onSave: (patch: UpdateVendorInput, extras: ContactExtras) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(vendor.name);
  const [companyName, setCompanyName] = useState(vendor.companyName ?? "");
  const [email, setEmail] = useState(vendor.email ?? "");
  const [phone, setPhone] = useState(vendor.phone ?? "");
  const [taxId, setTaxId] = useState(vendor.taxId ?? "");
  const [defaultCategory, setDefaultCategory] = useState(vendor.defaultExpenseAccountId ?? "");
  const [is1099, setIs1099] = useState(vendor.is1099Contractor);
  const [x, setX] = useState<ContactExtras>(extras);
  const [showPreview, setShowPreview] = useState(false);
  const [showLines, setShowLines] = useState(Boolean(extras.street2));
  const [achAccount, setAchAccount] = useState("");
  const [achRouting, setAchRouting] = useState(extras.achRouting ?? "");
  const [saving, setSaving] = useState(false);
  const refs = useRef<Partial<Record<SectionId, HTMLElement | null>>>({});
  const set = (key: keyof ContactExtras) => (event: { target: { value: string } }) => setX((current) => ({ ...current, [key]: event.target.value }));

  // Without split address parts yet (an older vendor), start the street line from the single address.
  useEffect(() => {
    if (!extras.street1 && !extras.city && vendor.address) setX((current) => ({ ...current, street1: vendor.address }));
  }, [extras.street1, extras.city, vendor.address]);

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
  const preview = composeAddress(x);

  // The vendor API keeps the old value when a field is sent empty, so a cleared field would silently come back.
  const clearedFields = [
    vendor.companyName && companyName.trim() === "" ? "Company name" : "",
    vendor.email && email.trim() === "" ? "Email" : "",
    vendor.phone && phone.trim() === "" ? "Phone number" : "",
    vendor.address && !composeAddress(x) ? "Address" : "",
    vendor.taxId && taxId.trim() === "" ? "Business ID" : "",
    vendor.defaultExpenseAccountId && defaultCategory === "" ? "Default expense category" : ""
  ].filter(Boolean);

  const accountError = accountNumberError(achAccount);
  const routingError = routingNumberError(achRouting);
  const renamed = name.trim() !== "" && name.trim() !== vendor.name;

  async function save() {
    if (!name.trim() || clearedFields.length > 0 || accountError || routingError) return;
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          companyName: companyName.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          address: composeAddress(x),
          taxId: taxId.trim() || undefined,
          defaultExpenseAccountId: defaultCategory || undefined,
          is1099Contractor: is1099
        },
        // Only the last four digits of a new account number are kept, never the number itself.
        { ...x, achAccountLast4: achAccount.trim() ? lastFour(achAccount) : x.achAccountLast4, achRouting: achRouting.trim() || undefined }
      );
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
              <InputField label="Company name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              <InputField label="Vendor display name *" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {renamed ? (
              <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">
                Transactions already entered under &quot;{vendor.name}&quot; keep that name, so they won&apos;t count toward this vendor&apos;s balance or list.
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-5 gap-4">
              <InputField label="Title" value={x.title ?? ""} onChange={set("title")} />
              <InputField label="First name" value={x.firstName ?? ""} onChange={set("firstName")} />
              <InputField label="Middle name" value={x.middleName ?? ""} onChange={set("middleName")} />
              <InputField label="Last name" value={x.lastName ?? ""} onChange={set("lastName")} />
              <InputField label="Suffix" value={x.suffix ?? ""} onChange={set("suffix")} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <InputField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <InputField label="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <p className="mt-1 text-sm text-[var(--color-icon-secondary)]">In Bill Pay, this email is used to get payments.</p>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <InputField label="Cc" value={x.cc ?? ""} onChange={set("cc")} />
              <InputField label="Bcc" value={x.bcc ?? ""} onChange={set("bcc")} />
              <InputField label="Mobile number" value={x.mobile ?? ""} onChange={set("mobile")} />
              <InputField label="Fax" value={x.fax ?? ""} onChange={set("fax")} />
              <InputField label="Other" value={x.other ?? ""} onChange={set("other")} />
              <InputField label="Website" value={x.website ?? ""} onChange={set("website")} />
            </div>
            <div className="mt-4">
              <InputField label="Name to print on checks" value={x.printName ?? ""} onChange={set("printName")} placeholder={name} />
            </div>
            <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">Everything here except the name, company, email and phone is saved in this browser only.</p>
          </Section>

          <Section id="address" refs={refs} icon={<MapPin className="h-6 w-6" aria-hidden="true" />} title="Address">
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Street address 1" value={x.street1 ?? ""} onChange={set("street1")} />
              {showLines ? <InputField label="Street address 2" value={x.street2 ?? ""} onChange={set("street2")} /> : <div />}
              <InputField label="City" value={x.city ?? ""} onChange={set("city")} />
              <InputField label="State" value={x.state ?? ""} onChange={set("state")} />
              <InputField label="ZIP code" value={x.zip ?? ""} onChange={set("zip")} />
              <InputField label="Country" value={x.country ?? ""} onChange={set("country")} />
            </div>
            {!showLines ? (
              <button type="button" onClick={() => setShowLines(true)} className="mt-3 flex items-center gap-1 text-base text-[var(--color-text-primary)] hover:underline">
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                Add lines
              </button>
            ) : null}
            <button type="button" onClick={() => setShowPreview((v) => !v)} className="mt-4 text-base text-[var(--color-link-action)] hover:underline">Preview address</button>
            {showPreview ? <p className="mt-2 text-base text-[var(--color-text-global)]">{preview ?? "No address entered yet."}</p> : null}
          </Section>

          <Section id="notes" refs={refs} icon={<SquarePen className="h-6 w-6" aria-hidden="true" />} title="Notes and attachments">
            <Textarea label="Notes" rows={4} value={x.notes ?? ""} onChange={set("notes")} />
            <p className="mb-1 mt-4 text-sm text-[var(--color-text-primary)]">Attachments</p>
            <VendorAttachments vendorId={vendor.id} />
          </Section>

          <Section id="ach" refs={refs} icon={<Landmark className="h-6 w-6" aria-hidden="true" />} title="Bill Pay ACH info">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <InputField
                  label="Bank account number"
                  inputMode="numeric"
                  autoComplete="off"
                  value={achAccount}
                  onChange={(e) => setAchAccount(e.target.value)}
                  placeholder={extras.achAccountLast4 ? maskedAccount(extras.achAccountLast4) : undefined}
                />
                <p className={`mt-1 text-sm ${accountError ? "text-[var(--color-negative)]" : "text-[var(--color-icon-secondary)]"}`}>{accountError ?? "Bank account number is 5-17 digits."}</p>
              </div>
              <div>
                <InputField label="Routing number" inputMode="numeric" autoComplete="off" value={achRouting} onChange={(e) => setAchRouting(e.target.value)} />
                <p className={`mt-1 text-sm ${routingError ? "text-[var(--color-negative)]" : "text-[var(--color-icon-secondary)]"}`}>{routingError ?? "Routing number is 9 digits."}</p>
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 text-sm text-[var(--color-text-primary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Check the payment info. Payments sent to the wrong recipient may not be recoverable.
            </p>
            <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">
              Bill Pay isn&apos;t connected yet, so no payment is sent. Only the last four digits of the account number are kept in this browser, never the whole number.
              {extras.achAccountLast4 ? ` On file: ${maskedAccount(extras.achAccountLast4)}. Type a new number to replace it.` : ""}
            </p>
            {extras.achAccountLast4 || extras.achRouting ? (
              <button
                type="button"
                onClick={() => {
                  setAchAccount("");
                  setAchRouting("");
                  setX((c) => ({ ...c, achAccountLast4: undefined, achRouting: undefined }));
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
              <InputField label="Business ID No. / Social Security No." value={taxId} onChange={(e) => setTaxId(e.target.value)} />
            </div>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Payments</p>
            <div className="grid grid-cols-2 gap-4">
              <Select label="Terms" value={x.terms ?? ""} onChange={(value) => setX((c) => ({ ...c, terms: value }))} options={[{ value: "", label: "None" }, ...BILL_TERMS.map((t) => ({ value: t.value, label: t.label }))]} placeholder="" allowCustomValue={false} />
              <InputField label="Account no." value={x.accountNo ?? ""} onChange={set("accountNo")} />
            </div>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Accounting</p>
            <Select label="Default expense category" value={defaultCategory} onChange={setDefaultCategory} options={[{ value: "", label: "None" }, ...expenseAccountOptions]} placeholder="Choose account" allowCustomValue={false} />
            <div className="mt-4">
              <Checkbox label="Track payments for 1099" checked={is1099} onChange={(e) => setIs1099(e.target.checked)} />
            </div>
            <p className="mb-2 mt-6 text-base font-semibold text-[var(--color-text-global)]">Opening balance</p>
            <div className="grid grid-cols-2 gap-4" title="The opening balance can only be set when a vendor is created">
              <InputField label="Opening balance" disabled value="" onChange={() => undefined} />
              <InputField label="As of" disabled value={formatUsDate(localTodayIso())} onChange={() => undefined} />
            </div>
          </Section>
        </div>

        {clearedFields.length > 0 ? (
          <p role="alert" className="border-t border-[var(--color-divider-tertiary)] px-6 py-3 text-sm text-[var(--color-negative)]">
            {clearedFields.join(", ")} can&apos;t be emptied yet, because the saved value would stay. Type a new value instead, or put the old one back.
          </p>
        ) : null}
        <div className="flex justify-end gap-3 border-t border-[var(--color-divider-tertiary)] px-6 py-4">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving || name.trim() === "" || clearedFields.length > 0 || Boolean(accountError) || Boolean(routingError)}>{saving ? "Saving..." : "Save"}</Button>
        </div>
      </div>
    </div>
  );
}
