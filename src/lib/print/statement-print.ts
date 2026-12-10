import { STATEMENT_TYPE_LABELS, type StatementData } from "@/lib/accounting/customer-statement";

const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const escape = (value: string) => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The printable customer statement. */
export function statementHtml(data: StatementData, companyName: string, customerName: string, number: string): string {
  const open = data.type === "OPEN_ITEM";
  const rows = data.lines
    .map(
      (l) =>
        `<tr><td>${usDate(l.date)}</td><td>${escape(l.description)}</td>${open ? `<td>${l.dueDate ? usDate(l.dueDate) : ""}</td>` : ""}<td class="n">${l.charge ? num(l.charge) : ""}</td><td class="n">${l.payment ? num(l.payment) : ""}</td><td class="n">${num(l.balance)}</td></tr>`
    )
    .join("");
  const begin =
    data.type === "BALANCE_FORWARD"
      ? `<tr><td>${usDate(data.startDate)}</td><td>Balance forward</td><td class="n"></td><td class="n"></td><td class="n">${num(data.beginningBalance)}</td></tr>`
      : "";
  const head = open
    ? '<th>Date</th><th>Description</th><th>Due date</th><th class="n">Amount</th><th class="n">Payment</th><th class="n">Balance</th>'
    : '<th>Date</th><th>Description</th><th class="n">Charge</th><th class="n">Payment</th><th class="n">Balance</th>';
  const empty = data.lines.length === 0 && !begin ? `<tr><td colspan="${open ? 6 : 5}">No activity in this period.</td></tr>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>Statement ${escape(number)}</title>
<style>
body{font:12px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:40px 48px}
.co{font-weight:bold;font-size:15px;margin:0 0 32px}h1{font-size:20px;font-weight:normal;margin:0 0 12px}
.meta{display:flex;justify-content:space-between;margin-bottom:24px}.lbl{color:#777;font-size:11px;text-transform:uppercase}
.kv{display:grid;grid-template-columns:auto auto;column-gap:48px}
table{width:100%;border-collapse:collapse}th{background:#eee;font-weight:normal;font-size:11px;text-transform:uppercase;text-align:left;padding:8px 6px}
td{padding:10px 6px;border-bottom:1px dashed #aaa}.n{text-align:right}th.n{text-align:right}
.due{margin:16px 0 0 auto;width:45%;font-size:16px;font-weight:bold;display:flex;justify-content:space-between}
</style></head><body>
<p class="co">${escape(companyName)}</p>
<h1>STATEMENT</h1>
<div class="meta"><div><div class="lbl">To</div>${escape(customerName)}</div>
<div class="kv"><span class="lbl">Statement no.</span><span>${escape(number)}</span><span class="lbl">Type</span><span>${STATEMENT_TYPE_LABELS[data.type]}</span><span class="lbl">Period</span><span>${usDate(data.startDate)} - ${usDate(data.endDate)}</span></div></div>
<table><thead><tr>${head}</tr></thead><tbody>${begin}${rows}${empty}</tbody></table>
<div class="due"><span>BALANCE DUE</span><span>$${num(data.endingBalance)}</span></div>
</body></html>`;
}
