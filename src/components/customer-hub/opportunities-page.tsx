"use client";

import { useCompanyData } from "@/lib/local-store/use-company-data";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { COPY_TO_KEYS } from "@/lib/accounting/document-lines";
import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompany } from "@/lib/company/company-provider";
import { localTodayIso } from "@/shared/utils/date";
import { companyScopedKey, localId } from "@/lib/local-store/use-local-collection";
import { OPPORTUNITY_STAGES, pipelineSummary, type Opportunity, type OpportunityStage } from "@/lib/sales/opportunities";
import { useCustomers } from "@/lib/hooks/use-customers";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";

export const opportunitiesKey = (companyName: string | undefined) => (companyName ? companyScopedKey(companyName, "opportunities") : "newgl:phase1:pending:opportunities");

// A simple sales pipeline: what might still become a sale, how far along it is, and what it is worth.
// Kept per company on the server; it does not touch the books until an estimate or invoice is made.
export function OpportunitiesPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const router = useRouter();
  const { items: customers } = useCustomers();
  const [list, setList] = useCompanyData<Opportunity[]>(opportunitiesKey(activeCompany?.name), []);
  const [name, setName] = useState("");
  const [customer, setCustomer] = useState("");
  const [value, setValue] = useState("");
  const [close, setClose] = useState("");
  const summary = pipelineSummary(list);

  function add() {
    const amount = Number(value);
    if (!name.trim()) return toast({ variant: "error", title: "Name the opportunity" });
    if (!Number.isFinite(amount) || amount < 0) return toast({ variant: "error", title: "Enter the expected value" });
    setList((current) => [{ id: localId(), name: name.trim(), customer: customer.trim(), value: amount, stage: "LEAD", expectedClose: close, createdAt: localTodayIso() }, ...current]);
    setName("");
    setCustomer("");
    setValue("");
    setClose("");
  }
  // Opens a new estimate or invoice filled in from the opportunity; nothing is saved until that form is.
  function makeDocument(o: Opportunity, kind: "estimate" | "invoice") {
    const match = customers.find((c) => c.name.toLowerCase() === o.customer.toLowerCase());
    try {
      window.localStorage.setItem(COPY_TO_KEYS[kind], JSON.stringify({ customer: match?.id ?? o.customer, memo: o.name, lines: [{ description: o.name, amount: o.value }] }));
    } catch {
      return toast({ variant: "error", title: "Could not copy this opportunity" });
    }
    router.push(kind === "invoice" ? "/all-apps/sales-get-paid/invoices?new=1&copy=1" : "/all-apps/customer-hub/estimates?new=1&copy=1");
  }
  const setStage = (id: string, stage: OpportunityStage) => setList((current) => current.map((o) => (o.id === id ? { ...o, stage } : o)));

  return (
    <div className="px-6 py-6">
      <PageBreadcrumb section="Customer Hub" title="Opportunities" />
      <h1 className={PAGE_TITLE_CLASS}>Opportunities</h1>
      <p className="mt-2 text-sm text-[var(--color-text-primary)]">{summary.open} open worth {money(summary.openValue)} · won {money(summary.wonValue)}</p>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div className="w-[240px]"><label className={LABEL} htmlFor="opp-name">Opportunity</label><InputField id="opp-name" value={name} onChange={(event) => setName(event.target.value)} /></div>
        <div className="w-[220px]">
          <label className={LABEL} htmlFor="opp-customer">Customer</label>
          <InputField id="opp-customer" list="opp-customers" value={customer} onChange={(event) => setCustomer(event.target.value)} />
          <datalist id="opp-customers">{customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
        </div>
        <div className="w-[140px]"><label className={LABEL} htmlFor="opp-value">Expected value</label><InputField id="opp-value" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} /></div>
        <div className="w-[170px]"><label className={LABEL} htmlFor="opp-close">Expected close</label><InputField id="opp-close" type="date" value={close} onChange={(event) => setClose(event.target.value)} /></div>
        <Button onClick={add}>Add opportunity</Button>
      </div>

      <table className="mt-6 w-full text-left text-sm">
        <thead><tr className="border-b border-[var(--color-divider-tertiary)]"><th className="py-2">Opportunity</th><th>Customer</th><th className="text-right">Value</th><th>Expected close</th><th>Stage</th><th /></tr></thead>
        <tbody>
          {list.length === 0 ? <tr><td colSpan={6} className="py-6 text-center text-[var(--color-icon-secondary)]">No opportunities yet.</td></tr> : null}
          {list.map((o) => (
            <tr key={o.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="py-2">{o.name}</td>
              <td>{o.customer}</td>
              <td className="text-right">{money(o.value)}</td>
              <td>{o.expectedClose}</td>
              <td>
                <select aria-label={`Stage of ${o.name}`} value={o.stage} onChange={(event) => setStage(o.id, event.target.value as OpportunityStage)} className="h-8 rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2">
                  {OPPORTUNITY_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </td>
              <td className="text-right">
                <div className="flex justify-end gap-3">
                  {o.stage === "LOST" ? null : (
                    <>
                      <button type="button" onClick={() => makeDocument(o, "estimate")} className="text-[var(--color-link-action)] hover:underline">Create estimate</button>
                      <button type="button" onClick={() => makeDocument(o, "invoice")} className="text-[var(--color-link-action)] hover:underline">Create invoice</button>
                    </>
                  )}
                  <button type="button" aria-label={`Delete ${o.name}`} onClick={() => setList((current) => current.filter((x) => x.id !== o.id))} className="text-[var(--color-link-action)] hover:underline">Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
