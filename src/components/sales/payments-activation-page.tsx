"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronLeft, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { startPaymentSetup, type PaymentSetupProfile, type SetupAddress } from "@/lib/services/payments-service";

const STEPS = ["Get started", "Business information", "Owner information", "Deposit account"] as const;
const RATES_URL = "https://stripe.com/pricing";
const BUSINESS_TYPES = [
  { value: "sole_proprietorship", label: "Sole Proprietorship" },
  { value: "partnership", label: "Partnership" },
  { value: "llc", label: "Limited Liability Corp" },
  { value: "corporation", label: "Corporation" },
  { value: "non_profit", label: "Non-Profit Organization" }
];
const INDUSTRIES = ["Advertising Services", "Accounting and Bookkeeping", "Construction", "Consulting", "Education", "Food and Beverage", "Health and Wellness", "Legal Services", "Marketing", "Professional Services", "Real Estate", "Retail", "Software and Technology", "Transportation"].map((v) => ({ value: v, label: v }));
const STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ").map((v) => ({ value: v, label: v }));

type Address = { line1: string; city: string; state: string; zip: string };
const emptyAddress: Address = { line1: "", city: "", state: "", zip: "" };
const toApiAddress = (a: Address): SetupAddress | undefined => (a.line1 && a.city && a.state && a.zip ? { line1: a.line1, city: a.city, state: a.state, postalCode: a.zip } : undefined);

const inputClass = "h-12 w-full rounded border border-[var(--color-input-border-primary)] bg-transparent px-4 text-base text-[var(--color-text-global)] outline-none focus:border-[var(--override-focus)] focus:shadow-[0_0_0_1px_var(--override-focus)]";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-base text-[var(--color-text-primary)]">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-base text-[var(--color-text-primary)]">{hint}</span> : null}
    </label>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-3 text-base text-[var(--color-text-global)]">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-[var(--color-ui-primary)]" : "bg-[#8d9096]"}`}>
        <span className={`absolute left-0 top-1 h-4 w-4 rounded-full bg-white transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`} />
      </button>
      {label}
    </label>
  );
}

function AddressFields({ label, value, onChange }: { label: string; value: Address; onChange: (a: Address) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-base text-[var(--color-text-primary)]">{label}</span>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        <input aria-label={label} value={value.line1} onChange={(e) => onChange({ ...value, line1: e.target.value })} placeholder="Search by address" className={`${inputClass} pl-11`} />
      </div>
      {value.line1 ? (
        <>
          <Field label="City"><input value={value.city} onChange={(e) => onChange({ ...value, city: e.target.value })} className={inputClass} /></Field>
          <Select label="State" value={value.state} onChange={(state) => onChange({ ...value, state })} options={STATES} placeholder="" allowCustomValue={false} showCheckmark menuInPortal />
          <Field label="ZIP code"><input inputMode="numeric" value={value.zip} onChange={(e) => onChange({ ...value, zip: e.target.value })} className={inputClass} /></Field>
        </>
      ) : null}
    </div>
  );
}

/**
 * "Set up online payments", QuickBooks' four-step activation: Get started, Business information, Owner
 * information, Deposit account. The answers pre-fill the company's Stripe account; Stripe's own page then
 * collects the bank account and the terms. The SSN digits go straight to Stripe and are never saved here.
 */
export function PaymentsActivationPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [legalName, setLegalName] = useState(activeCompany?.name ?? "");
  // The company can finish loading after the first paint.
  useEffect(() => {
    if (activeCompany?.name) setLegalName((current) => current || activeCompany.name);
  }, [activeCompany?.name]);
  const [phone, setPhone] = useState("");
  const [ssn, setSsn] = useState("");
  const [dba, setDba] = useState("");
  const [sameName, setSameName] = useState(true);
  const [businessType, setBusinessType] = useState("");
  const [industry, setIndustry] = useState("");
  const [email, setEmail] = useState("");
  const [bizPhone, setBizPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState<Address>(emptyAddress);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [dob, setDob] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [samePhone, setSamePhone] = useState(true);
  const [ownerAddress, setOwnerAddress] = useState<Address>(emptyAddress);
  const [sameAddress, setSameAddress] = useState(false);
  const [amex, setAmex] = useState(true);

  const close = () => router.push("/all-apps/sales-get-paid");

  function next(from: number) {
    setError("");
    if (from === 1) {
      if (!businessType) return setError("Choose how your business is structured.");
      if (!email.trim()) return setError("Enter a business email.");
    }
    if (from === 2) {
      if (!first.trim() || !last.trim()) return setError("Enter the owner's legal first and last name.");
      if (dob && !/^\d{2}\/\d{2}\/\d{4}$/.test(dob)) return setError("Enter the date of birth as MM/DD/YYYY.");
      if (ssn && !/^\d{4}$/.test(ssn)) return setError("Enter the last 4 digits of the SSN.");
    }
    setStep(from + 1);
  }

  async function complete() {
    setBusy(true);
    setError("");
    const home = sameAddress ? address : ownerAddress;
    const profile: PaymentSetupProfile = {
      legalName: legalName.trim(),
      dba: sameName ? undefined : dba.trim() || undefined,
      businessType: (businessType || "sole_proprietorship") as PaymentSetupProfile["businessType"],
      industry: industry || undefined,
      email: email.trim() || undefined,
      phone: (samePhone ? bizPhone || phone : bizPhone) || undefined,
      website: website.trim() || undefined,
      address: toApiAddress(address),
      owner: { firstName: first.trim(), lastName: last.trim(), dob: dob || undefined, ssnLast4: ssn || undefined, phone: (samePhone ? bizPhone || phone : ownerPhone) || undefined, address: toApiAddress(home) }
    };
    try {
      window.location.href = (await startPaymentSetup(profile)).url;
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Could not start payment setup.");
      toast({ variant: "error", title: "Could not start payment setup" });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--color-container-background-primary)]">
      <div className="flex items-center justify-between bg-[var(--color-container-background-secondary,transparent)] px-8 py-5">
        <h1 className="text-[28px] text-[var(--color-text-global)]">Set up online payments</h1>
        <button type="button" onClick={close} aria-label="Close" className="text-[var(--color-text-global)]"><X className="h-7 w-7" aria-hidden="true" /></button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[1260px] gap-10 px-8 py-16">
          <ol className="h-fit w-[340px] shrink-0 rounded-lg border-2 border-[var(--color-divider-tertiary)]">
            {STEPS.map((name, index) => (
              <li key={name} className={`flex items-center gap-4 border-b border-[var(--color-divider-tertiary)] px-5 py-5 last:border-b-0 ${index === step ? "border-l-4 border-l-[#0b6f5a]" : ""} ${index > step ? "text-[var(--color-text-disabled)]" : "text-[var(--color-text-global)]"}`}>
                {index < step ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0b6f5a] text-white"><Check className="h-4 w-4" aria-hidden="true" /></span>
                ) : (
                  <span className={`h-7 w-7 rounded-full border-2 ${index === step ? "border-[#0b6f5a] border-r-transparent" : "border-[var(--color-divider-tertiary)]"}`} />
                )}
                <span className="text-base">{name}</span>
              </li>
            ))}
          </ol>

          <div className="min-w-0 max-w-[890px] flex-1">
            {step === 0 ? (
              <>
                <h2 className="text-[32px] font-semibold text-[var(--color-text-global)]">Let&apos;s get your Payments account set up.</h2>
                <p className="mt-2 text-lg text-[var(--color-text-primary)]">
                  Give your customers the flexibility to pay by card or ACH. <a href={RATES_URL} target="_blank" rel="noreferrer" className="font-semibold text-[var(--color-link-action)] underline">See how our rates compare.</a>
                </p>
                <div className="mt-8 flex flex-col gap-6">
                  <Field label="Legal business name"><input value={legalName} onChange={(e) => setLegalName(e.target.value)} className={inputClass} /></Field>
                  <Field label="Owner’s phone number" hint="A verification code may be sent. Standard rates apply."><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} /></Field>
                  <Field label="Last 4 digits of business owner’s SSN" hint="Don't worry, this won't impact your credit score."><input inputMode="numeric" maxLength={4} value={ssn} onChange={(e) => setSsn(e.target.value.replace(/\D/g, ""))} placeholder="XXXX" className={inputClass} /></Field>
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <h2 className="text-[32px] font-semibold text-[var(--color-text-global)]">Enter your business details</h2>
                <p className="mt-2 text-lg text-[var(--color-text-primary)]">Provide your business information below so we can verify your account and set up payments for you. <a href={RATES_URL} target="_blank" rel="noreferrer" className="font-semibold text-[var(--color-link-action)] underline">See how our rates compare.</a></p>
                <div className="mt-8 flex flex-col gap-5 rounded-lg border border-[var(--color-divider-tertiary)] p-8">
                  <h3 className="text-xl font-semibold text-[var(--color-text-global)]">About the business</h3>
                  <Field label="Legal business name"><input value={legalName} onChange={(e) => setLegalName(e.target.value)} className={inputClass} /></Field>
                  <Field label="Company DBA" hint={'For example, if your legal business name is "Cleaning Fairy LLC", but you serve customers as "Fairy Maids", then "Fairy Maids" is your DBA.'}>
                    <input value={sameName ? legalName : dba} disabled={sameName} onChange={(e) => setDba(e.target.value)} className={inputClass} />
                  </Field>
                  <Toggle checked={sameName} onChange={setSameName} label="Same as legal business name" />
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div><Select label="Business type" value={businessType} onChange={setBusinessType} options={BUSINESS_TYPES} placeholder="" allowCustomValue={false} showCheckmark menuInPortal /><p className="mt-1.5 text-base text-[var(--color-text-primary)]">How your business is structured.</p></div>
                    <div><Select label="Industry" value={industry} onChange={setIndustry} options={INDUSTRIES} placeholder="Start typing and select the best match" allowCustomValue={false} menuInPortal /><p className="mt-1.5 text-base text-[var(--color-text-primary)]">Your main business activity.</p></div>
                    <Field label="Business email" hint="The email that will be used to contact you."><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} /></Field>
                    <Field label="Business phone number"><input type="tel" value={bizPhone} onChange={(e) => setBizPhone(e.target.value)} className={inputClass} /></Field>
                  </div>
                  <Field label="Website (optional)" hint="Where people find your business online."><input value={website} onChange={(e) => setWebsite(e.target.value)} className={inputClass} /></Field>
                  <AddressFields label="Business address" value={address} onChange={setAddress} />
                  <p className="-mt-1 text-base text-[var(--color-text-primary)]">The address you use for filing taxes.</p>
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <h2 className="text-[32px] font-semibold text-[var(--color-text-global)]">Enter your owners&apos; details</h2>
                <p className="mt-2 text-lg text-[var(--color-text-primary)]">Provide your owner information below so we can verify your account and set up payments for you.</p>
                <div className="mt-8 flex flex-col gap-5 rounded-lg border border-[var(--color-divider-tertiary)] p-8">
                  <h3 className="text-xl font-semibold text-[var(--color-text-global)]">About the owner</h3>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Owner's legal first name"><input value={first} onChange={(e) => setFirst(e.target.value)} className={inputClass} /></Field>
                    <Field label="Owner's legal last name"><input value={last} onChange={(e) => setLast(e.target.value)} className={inputClass} /></Field>
                    <Field label="Owner's date of birth" hint="Format: MM/DD/YYYY"><input value={dob} onChange={(e) => setDob(e.target.value)} placeholder="MM/DD/YYYY" className={inputClass} /></Field>
                    <Field label="Last 4 digits of business owner’s SSN" hint="Don't worry, this won't impact your credit score."><input inputMode="numeric" maxLength={4} value={ssn} onChange={(e) => setSsn(e.target.value.replace(/\D/g, ""))} placeholder="XXXX" className={inputClass} /></Field>
                  </div>
                  <Field label="Owner’s phone number"><input type="tel" value={samePhone ? bizPhone || phone : ownerPhone} disabled={samePhone} onChange={(e) => setOwnerPhone(e.target.value)} className={inputClass} /></Field>
                  <Toggle checked={samePhone} onChange={setSamePhone} label="Same as business phone" />
                  <AddressFields label="Owner's address" value={sameAddress ? address : ownerAddress} onChange={setOwnerAddress} />
                  <Toggle checked={sameAddress} onChange={setSameAddress} label="Same as business address" />
                </div>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <h2 className="text-[32px] font-semibold text-[var(--color-text-global)]">Deposit account</h2>
                <p className="mt-2 text-lg text-[var(--color-text-primary)]">Where do you want to deposit the funds?</p>
                <div className="mt-8 rounded-lg border border-[var(--color-divider-tertiary)] p-6">
                  <div className="flex items-center justify-between rounded bg-[var(--color-container-background-accent)] px-6 py-5">
                    <span className="text-lg font-semibold text-[var(--color-text-global)]">Add a bank account</span>
                    <Button size="sm" disabled={busy} onClick={() => void complete()}>Add</Button>
                  </div>
                  <p className="mt-3 text-sm text-[var(--color-text-primary)]">You&apos;ll enter your bank details securely on Stripe&apos;s page.</p>
                </div>
                <label className="mt-6 flex items-start gap-3 text-base text-[var(--color-text-primary)]">
                  <input type="checkbox" checked={amex} onChange={(e) => setAmex(e.target.checked)} className="mt-1 h-5 w-5 accent-[#0b6f5a]" />
                  If you accept American Express payments, you direct us to share information with American Express for their own marketing purposes. Uncheck this box to opt out.
                </label>
                <p className="mt-6 text-base text-[var(--color-text-primary)]">By selecting &lsquo;Complete set up&rsquo;, you acknowledge and agree to Stripe&apos;s terms of service. The details you entered are used to verify your identity and keep your account secure.</p>
              </>
            ) : null}
            {error ? <p role="alert" className="mt-6 text-base text-[var(--color-negative)]">{error}</p> : null}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-4 border-t border-[var(--color-divider-tertiary)] px-8 py-5">
        <Button variant="secondary" onClick={() => (step === 0 ? close() : setStep(step - 1))}><ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />Back</Button>
        {step === 0 ? (
          <>
            <Button variant="secondary" onClick={() => setStep(1)}>Enter info manually</Button>
            <Button variant="primary" disabled title="Not available yet">Continue with autofill</Button>
          </>
        ) : step === 3 ? (
          <Button variant="primary" disabled={busy} onClick={() => void complete()}>{busy ? "Opening Stripe..." : "Complete set up"}</Button>
        ) : (
          <Button variant="primary" onClick={() => next(step)}>Save and continue</Button>
        )}
      </div>
    </div>
  );
}
