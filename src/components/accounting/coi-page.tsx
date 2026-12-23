"use client";

import { useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { useVendors } from "@/lib/hooks/use-vendors";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, localId, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { localTodayIso } from "@/shared/utils/date";

type Certificate = { id: string; vendor: string; policy: string; number: string; expires: string };
const POLICIES = ["General liability", "Workers' compensation", "Auto", "Umbrella", "Professional", "Other"];
const show = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const daysUntil = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00`) - Date.parse(`${localTodayIso()}T00:00:00`)) / 86_400_000);

// RIGHTTOOL #231 COI Manager
/** RightTool's certificate-of-insurance manager: each vendor's policies and when they run out. Kept in this browser, per company. */
export function CoiPage() {
  const { activeCompany } = useCompany();
  const { items: vendors } = useVendors();
  const [certs, setCerts] = usePersistedJSON<Certificate[]>(activeCompany ? companyScopedKey(activeCompany.name, "vendor-certificates") : "newgl:phase1:pending:vendor-certificates", []);
  const [vendor, setVendor] = useState("");
  const [policy, setPolicy] = useState(POLICIES[0]!);
  const [number, setNumber] = useState("");
  const [expires, setExpires] = useState("");
  const sorted = [...certs].sort((a, b) => a.expires.localeCompare(b.expires));
  const withCert = new Set(certs.map((c) => c.vendor));
  const missing = vendors.filter((v) => v.status === "ACTIVE" && !withCert.has(v.name));
  const status = (c: Certificate) => { const d = daysUntil(c.expires); return d < 0 ? { text: `Expired ${-d} day${d === -1 ? "" : "s"} ago`, bad: true } : d <= 30 ? { text: `Expires in ${d} day${d === 1 ? "" : "s"}`, bad: true } : { text: "Current", bad: false }; };
  const add = () => { setCerts([...certs, { id: localId(), vendor, policy, number: number.trim(), expires }]); setNumber(""); setExpires(""); };

  return (
    <div className="px-8 py-6">
      <h1 className={`${PAGE_TITLE_CLASS} mb-1`}>Vendor insurance certificates</h1>
      <p className="mb-5 text-sm text-[var(--color-text-primary)]">Keep each vendor&apos;s policies and see which ones have run out or will within 30 days. Saved in this browser.</p>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="w-64"><Select label="Vendor" value={vendor} onChange={setVendor} options={vendors.map((v) => ({ value: v.name, label: v.name }))} placeholder="Choose a vendor" allowCustomValue={false} menuInPortal /></div>
        <div className="w-56"><Select label="Policy" value={policy} onChange={setPolicy} options={POLICIES.map((p) => ({ value: p, label: p }))} placeholder="" allowCustomValue={false} menuInPortal /></div>
        <div className="w-48"><InputField label="Policy number" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
        <div className="w-44"><label className="mb-1 block text-sm text-[var(--color-text-primary)]">Expires</label><DateField value={expires} onChange={setExpires} /></div>
        <Button variant="primary" disabled={!vendor || !expires} onClick={add}>Add certificate</Button>
      </div>
      <table className="mb-8 w-full max-w-4xl text-sm">
        <thead><tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-xs uppercase"><th className="py-2">Vendor</th><th>Policy</th><th>Number</th><th>Expires</th><th>Status</th><th /></tr></thead>
        <tbody>
          {sorted.map((c) => { const s = status(c); return (
            <tr key={c.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="py-2">{c.vendor}</td><td>{c.policy}</td><td>{c.number}</td><td>{show(c.expires)}</td>
              <td className={s.bad ? "font-semibold text-[var(--color-negative)]" : ""}>{s.text}</td>
              <td className="text-right"><button type="button" onClick={() => setCerts(certs.filter((x) => x.id !== c.id))} className="text-[var(--color-negative)] hover:underline">Remove</button></td>
            </tr>
          ); })}
          {sorted.length === 0 ? <tr><td colSpan={6} className="py-8 text-center text-[var(--color-text-primary)]">No certificates yet.</td></tr> : null}
        </tbody>
      </table>
      {missing.length > 0 && certs.length > 0 ? <p className="text-sm text-[var(--color-text-primary)]"><strong className="text-[var(--color-text-global)]">Vendors with no certificate:</strong> {missing.map((v) => v.name).join(", ")}</p> : null}
    </div>
  );
}
