import { tokenizeCsvText } from "@/modules/accounting/domain/parse-csv";
import type { ImportTransactionRowInput } from "@/modules/accounting/domain/models";

// RIGHTTOOL #146 Bulk Create In Register
// RightTool's "Bulk Create In Register": single-line transactions from a CSV, with a template to start from.

export const BULK_TEMPLATE = "Date,Ref No.,Payee,Memo,Payment,Deposit,Category\r\n12/20/2026,1001,Office Depot,Printer paper,45.20,,Office Supplies\r\n12/21/2026,,Acme Co,Invoice paid,,500.00,Sales\r\n";

type AccountRef = { id: string; name: string };

function toIso(text: string): string | null {
  const iso = rawIso(text);
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}
function rawIso(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(t);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}
const money = (text: string): number | null => {
  const t = text.trim();
  if (!t) return 0;
  const n = Number(t.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Turns the CSV into import rows (payments are negative, deposits positive). Problems are listed by CSV line number; good rows still come back. */
export function parseBulkRows(text: string, accounts: AccountRef[]): { rows: ImportTransactionRowInput[]; errors: string[] } | string {
  const table = tokenizeCsvText(text);
  if (table.length < 2) return "The file has no rows.";
  const head = table[0].map((h) => h.trim().toLowerCase());
  const at = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const col = { date: at("date"), ref: at("ref no.", "ref no", "ref", "number"), payee: at("payee", "name"), memo: at("memo", "description"), pay: at("payment", "spent"), dep: at("deposit", "received"), cat: at("category", "account") };
  if (col.date < 0 || col.cat < 0 || (col.pay < 0 && col.dep < 0)) return "The first row needs Date, Category and Payment or Deposit headings. Use the template.";
  const byName = new Map(accounts.map((a) => [a.name.trim().toLowerCase(), a.id]));
  const rows: ImportTransactionRowInput[] = [];
  const errors: string[] = [];
  table.slice(1).forEach((r, i) => {
    const line = i + 2;
    const date = toIso(r[col.date] ?? "");
    const pay = col.pay >= 0 ? money(r[col.pay] ?? "") : 0;
    const dep = col.dep >= 0 ? money(r[col.dep] ?? "") : 0;
    const category = byName.get((r[col.cat] ?? "").trim().toLowerCase());
    if (!date) return void errors.push(`Line ${line}: the date isn't valid.`);
    if (pay === null || dep === null) return void errors.push(`Line ${line}: the amount isn't valid.`);
    if ((pay > 0) === (dep > 0)) return void errors.push(`Line ${line}: enter either a payment or a deposit.`);
    if (!category) return void errors.push(`Line ${line}: no account named "${(r[col.cat] ?? "").trim()}".`);
    rows.push({
      clientRowId: `bulk-${line}`,
      transactionDate: date,
      payee: col.payee >= 0 ? r[col.payee]?.trim() || undefined : undefined,
      memo: col.memo >= 0 ? r[col.memo]?.trim() || undefined : undefined,
      referenceNumber: col.ref >= 0 ? r[col.ref]?.trim() || undefined : undefined,
      amount: pay > 0 ? -pay : dep,
      categoryAccountId: category
    });
  });
  return { rows, errors };
}
