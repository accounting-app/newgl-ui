"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { buildStatement, nextStatementNumber, STATEMENT_TYPE_LABELS, type StatementInvoice, type StatementType } from "@/lib/accounting/customer-statement";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey, usePersistedJSON } from "@/lib/local-store/use-local-collection";
import { externalServices } from "@/lib/external-services";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { printHtml } from "@/lib/print/transaction-print";
import { statementHtml } from "@/lib/print/statement-print";
import type { Invoice } from "@/lib/services/invoices-service";
import { localTodayIso } from "@/shared/utils/date";
import type { Transaction } from "@/modules/accounting/domain/models";

const TH = "px-3 py-3 text-left text-[13px] font-semibold uppercase text-[var(--color-text-global)]";
const LINK = "font-medium text-[var(--color-link-action)] hover:underline";
const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

/** A statement that was created: the settings only. Its lines are always worked out from today's invoices and payments. */
export type SavedStatement = { id: string; number: string; customerId: string; createdOn: string; startDate: string; endDate: string; type: StatementType };

const DATE_FILTERS: { value: string; label: string; months: number | null }[] = [
  { value: "12m", label: "Last 12 months", months: 12 },
  { value: "6m", label: "Last 6 months", months: 6 },
  { value: "all", label: "All", months: null }
];

function monthsAgoIso(months: number): string {
  const d = new Date(`${localTodayIso()}T00:00:00`);
  d.setMonth(d.getMonth() - months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The customer's invoices with the date each payment was received, for the statement maths. */
export function toStatementInvoices(invoices: Invoice[], txns: Transaction[]): StatementInvoice[] {
  const dates = new Map(txns.map((t) => [t.id, t.transactionDate]));
  return invoices
    .filter((i) => i.status !== "DRAFT")
    .map((i) => ({
      invoiceNumber: i.invoiceNumber,
      invoiceDate: i.invoiceDate,
      dueDate: i.dueDate,
      amount: i.amount,
      payments: i.payments.map((p) => ({ date: dates.get(p.transactionId) ?? i.invoiceDate, amount: p.amount }))
    }));
}

export function CustomerStatementsPanel({
  customerId,
  customerName,
  customerEmail,
  invoices,
  txns,
  createOpen,
  onCreateOpen,
  onCreateClose
}: {
  customerId: string;
  customerName: string;
  customerEmail?: string;
  invoices: Invoice[];
  txns: Transaction[];
  createOpen: boolean;
  onCreateOpen: () => void;
  onCreateClose: () => void;
}) {
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const companyName = activeCompany?.label || activeCompany?.name || "";
  const key = activeCompany ? companyScopedKey(activeCompany.name, "customer-statements") : "newgl:phase1:pending:customer-statements";
  const [all, setAll] = usePersistedJSON<SavedStatement[]>(key, []);
  const [dateFilter, setDateFilter] = useState("12m");
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);
  const statementInvoices = useMemo(() => toStatementInvoices(invoices, txns), [invoices, txns]);

  const cutoff = DATE_FILTERS.find((f) => f.value === dateFilter)?.months;
  const shown = all
    .filter((s) => s.customerId === customerId && (cutoff == null || s.createdOn >= monthsAgoIso(cutoff)))
    .sort((a, b) => b.createdOn.localeCompare(a.createdOn) || Number(b.number) - Number(a.number));

  function email(statement: SavedStatement) {
    setEmailRequest({
      kind: "STATEMENT",
      relatedId: statement.id,
      to: customerEmail ?? "",
      subject: `Statement ${statement.number} from ${companyName}`,
      message: `Hi ${customerName},\n\nYour statement is below.\n\nThank you for your business.`,
      summary: `Statement ${statement.number}`,
      html: statementHtml(buildStatement(statementInvoices, statement.type, statement.startDate, statement.endDate), companyName, customerName, statement.number)
    });
  }

  function print(statement: SavedStatement) {
    printHtml(statementHtml(buildStatement(statementInvoices, statement.type, statement.startDate, statement.endDate), companyName, customerName, statement.number));
  }

  function create(settings: Pick<SavedStatement, "startDate" | "endDate" | "type">) {
    const statement: SavedStatement = { id: crypto.randomUUID(), number: nextStatementNumber(all.map((s) => s.number)), customerId, createdOn: localTodayIso(), ...settings };
    setAll([...all, statement]);
    onCreateClose();
    toast({ variant: "success", title: `Statement ${statement.number} created` });
    print(statement);
  }

  return (
    <div className="mt-8">
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
      <div className="mb-4 flex items-end gap-3">
        <div className="w-[190px]">
          <Select label="Date" value={dateFilter} onChange={setDateFilter} options={DATE_FILTERS.map((f) => ({ value: f.value, label: f.label }))} placeholder="Last 12 months" allowCustomValue={false} optionSize="sm" />
        </div>
        <Button variant="primary" className="ml-auto" onClick={onCreateOpen}>Create statement</Button>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-[var(--color-divider-tertiary)]">
            {["Date", "No.", "Customer", "Start date", "End date", "Statement type", "Action"].map((h) => (
              <th key={h} className={TH}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-3 py-10 text-center text-base">You have not created any statements yet.</td>
            </tr>
          ) : (
            shown.map((s) => (
              <tr key={s.id} className="border-b border-[var(--color-divider-tertiary)]">
                <td className="px-3 py-3">{usDate(s.createdOn)}</td>
                <td className="px-3 py-3">{s.number}</td>
                <td className="px-3 py-3">{customerName}</td>
                <td className="px-3 py-3">{usDate(s.startDate)}</td>
                <td className="px-3 py-3">{usDate(s.endDate)}</td>
                <td className="px-3 py-3">{STATEMENT_TYPE_LABELS[s.type]}</td>
                <td className="px-3 py-3">
                  <button type="button" onClick={() => print(s)} className={LINK}>Print</button>
                  <button type="button" disabled={!externalServices.email} title={externalServices.email ? undefined : "Email sending isn't switched on yet."} onClick={() => email(s)} className={`${LINK} ml-4 disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline`}>Send</button>
                  <button type="button" onClick={() => setAll(all.filter((x) => x.id !== s.id))} className={`${LINK} ml-4`}>Delete</button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {createOpen ? <CreateStatementModal customerName={customerName} onClose={onCreateClose} onCreate={create} /> : null}
    </div>
  );
}

function CreateStatementModal({ customerName, onClose, onCreate }: { customerName: string; onClose: () => void; onCreate: (settings: Pick<SavedStatement, "startDate" | "endDate" | "type">) => void }) {
  const [type, setType] = useState<StatementType>("BALANCE_FORWARD");
  const [startDate, setStartDate] = useState(() => monthsAgoIso(1));
  const [endDate, setEndDate] = useState(() => localTodayIso());
  const invalid = !startDate || !endDate || startDate > endDate;
  return (
    <Modal open onClose={onClose} title="Create statement" size="sm" onTop>
      <div className="flex flex-col gap-4">
        <p className="text-sm">Customer: {customerName}</p>
        <Select
          label="Statement type"
          value={type}
          onChange={(v) => setType(v as StatementType)}
          options={(Object.keys(STATEMENT_TYPE_LABELS) as StatementType[]).map((t) => ({ value: t, label: STATEMENT_TYPE_LABELS[t] }))}
          placeholder="Statement type"
          allowCustomValue={false}
        />
        <div>
          <label className="mb-1 block text-sm" htmlFor="stmt-start">Start date</label>
          <DateField id="stmt-start" value={startDate} onChange={setStartDate} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="stmt-end">End date</label>
          <DateField id="stmt-end" value={endDate} onChange={setEndDate} />
        </div>
        {startDate > endDate ? <p className="text-sm text-[var(--color-negative)]">The start date must be on or before the end date.</p> : null}
      </div>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={invalid} onClick={() => onCreate({ type, startDate, endDate })}>Create and print</Button>
      </div>
    </Modal>
  );
}
