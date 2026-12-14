"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useCompany } from "@/lib/company/company-provider";
import { useCompanyData } from "@/lib/local-store/use-company-data";
import { companyScopedKey } from "@/lib/local-store/use-local-collection";
import { localTodayIso } from "@/shared/utils/date";

export type RecordKind = "feedback" | "contract";
export type CustomerRecord = {
  id: string;
  customerId: string;
  kind: RecordKind;
  date: string;
  /** Feedback: "Feedback" or "Referral". Contract: its title. */
  title: string;
  details: string;
  rating?: string;
  value?: string;
  endDate?: string;
  status?: string;
};

const CONTRACT_STATUSES = ["Draft", "Sent", "Signed", "Ended"];
const FIELD = "w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 py-2 text-sm";
const usDate = (iso: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : "");

/** The company's customer feedback and contracts, kept on the server. */
export function useCustomerRecords() {
  const { activeCompany } = useCompany();
  return useCompanyData<CustomerRecord[]>(activeCompany ? companyScopedKey(activeCompany.name, "customer-records") : "newgl:phase1:pending:customer-records", []);
}

export function CustomerRecordModal({ kind, customerId, onSave, onClose }: { kind: RecordKind; customerId: string; onSave: (record: CustomerRecord) => void; onClose: () => void }) {
  const contract = kind === "contract";
  const [form, setForm] = useState({ title: contract ? "" : "Feedback", details: "", rating: "", value: "", date: localTodayIso(), endDate: "", status: "Draft" });
  const [error, setError] = useState("");
  const field = (key: keyof typeof form, label: string, type = "text") => (
    <label className="block text-sm">
      <span className="mb-1 block">{label}</span>
      <input type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={FIELD} />
    </label>
  );
  const choice = (key: "title" | "rating" | "status", label: string, options: [string, string][]) => (
    <label className="block text-sm">
      <span className="mb-1 block">{label}</span>
      <select value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={FIELD}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  function save() {
    if (contract && !form.title.trim()) return setError("Enter the contract's title.");
    if (!contract && !form.details.trim()) return setError(form.title === "Referral" ? "Enter who was referred." : "Enter what the customer said.");
    onSave({ id: crypto.randomUUID(), customerId, kind, date: form.date, title: form.title.trim(), details: form.details.trim(), ...(contract ? { value: form.value.trim(), endDate: form.endDate, status: form.status } : { rating: form.rating }) });
  }

  return (
    <Modal open onClose={onClose} title={contract ? "Add contract" : "Add feedback or referral"}>
      <div className="grid gap-3">
        {contract ? field("title", "Title") : choice("title", "Kind", [["Feedback", "Feedback"], ["Referral", "Referred customer"]])}
        {contract ? (
          <div className="grid grid-cols-2 gap-3">
            {field("date", "Start date", "date")}
            {field("endDate", "End date", "date")}
            {field("value", "Value", "number")}
            {choice("status", "Status", CONTRACT_STATUSES.map((s): [string, string] => [s, s]))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {field("date", "Date", "date")}
            {choice("rating", "Rating", [["", "No rating"], ...["5", "4", "3", "2", "1"].map((n): [string, string] => [n, `${n} of 5`])])}
          </div>
        )}
        <label className="block text-sm">
          <span className="mb-1 block">{contract ? "Notes" : form.title === "Referral" ? "Who was referred" : "What they said"}</span>
          <textarea value={form.details} onChange={(event) => setForm({ ...form, details: event.target.value })} className={`${FIELD} h-24`} />
        </label>
        {error ? <p role="alert" className="text-sm text-[var(--color-negative)]">{error}</p> : null}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}

export function CustomerRecordList({ records, onStatus, onRemove }: { records: CustomerRecord[]; onStatus: (id: string, status: string) => void; onRemove: (id: string) => void }) {
  if (records.length === 0) return null;
  return (
    <ul className="mt-6 max-w-[920px] divide-y divide-[var(--color-divider-tertiary)] rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]">
      {[...records].sort((a, b) => b.date.localeCompare(a.date)).map((record) => (
        <li key={record.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-semibold text-[var(--color-text-global)]">{record.kind === "contract" ? `Contract: ${record.title}` : record.title === "Referral" ? "Referred customer" : "Feedback"}</p>
            <p className="text-[var(--color-text-primary)]">
              {[usDate(record.date) + (record.endDate ? ` to ${usDate(record.endDate)}` : ""), record.value ? `$${Number(record.value).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "", record.rating ? `${record.rating} of 5` : ""].filter(Boolean).join(" · ")}
            </p>
            {record.details ? <p className="mt-1 whitespace-pre-wrap">{record.details}</p> : null}
          </div>
          <div className="flex items-center gap-3">
            {record.kind === "contract" ? (
              <select aria-label={`Status of ${record.title}`} value={record.status} onChange={(event) => onStatus(record.id, event.target.value)} className="rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-2 py-1 text-sm">
                {CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            ) : null}
            <button type="button" onClick={() => onRemove(record.id)} className="text-[var(--color-link-action)] hover:underline">Delete</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
