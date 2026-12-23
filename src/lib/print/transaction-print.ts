import { loadOptions } from "@/lib/display-options";
import { amountInWords } from "@/lib/print/amount-in-words";
import { DEFAULT_CHECK_SETTINGS, type CheckPrintSettings } from "@/lib/print/check-settings";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

// The printable page for a saved transaction: a plain document, or a check.

const TITLES: Partial<Record<Transaction["type"], string>> = {
  CHECK: "Check",
  DEPOSIT: "Deposit",
  SALES_RECEIPT: "Sales Receipt",
  RECEIVE_PAYMENT: "Payment Receipt",
  BILL_PAYMENT: "Bill Payment",
  CREDIT_MEMO: "Credit Memo",
  VENDOR_CREDIT: "Vendor Credit",
  CREDIT_CARD_CREDIT: "Credit Card Credit",
  EXPENSE: "Expense",
  JOURNAL_ENTRY: "Journal Entry",
  REFUND: "Refund",
  TRANSFER: "Transfer"
};

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const escape = (value: string) => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const multiline = (value: string) => escape(value).replace(/\n/g, "<br>");

function table(heads: string[], rows: string[][], numeric: number[]): string {
  const cell = (tag: "th" | "td", value: string, index: number) => `<${tag}${numeric.includes(index) ? ' class="n"' : ""}>${escape(value)}</${tag}>`;
  return `<table><thead><tr>${heads.map((h, i) => cell("th", h, i)).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((v, i) => cell("td", v, i)).join("")}</tr>`).join("")}</tbody></table>`;
}

// QBO's printed sales receipt: company block, BILL TO beside the receipt number and date, a service table, TOTAL and BALANCE DUE.
function salesReceiptHtml(txn: Transaction, accounts: Account[], companyName: string, productNames: ReadonlyMap<string, string>): string {
  const source = txn.postings.find((p) => p.accountId === txn.sourceAccountId);
  const lines = txn.postings.filter((p) => p !== source && p.type !== source?.type);
  const total = lines.reduce((sum, p) => sum + p.amount, 0);
  const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const number = txn.details?.number ?? txn.referenceNumber ?? "";
  const billTo = [txn.payee ?? "", txn.details?.billing ?? ""].filter(Boolean).join("\n");
  const rows = lines
    .map((p) => {
      const service = (p.details?.productId && productNames.get(p.details.productId)) || accounts.find((a) => a.id === p.accountId)?.name || "";
      return `<tr><td>${escape(service)}</td><td>${escape(p.description ?? "")}</td><td class="n">${escape(p.details?.qty ?? "")}</td><td class="n">${escape(p.details?.rate ?? "")}</td><td class="n">${num(p.amount)}</td></tr>`;
    })
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Sales Receipt${number ? ` ${escape(number)}` : ""}</title>
<style>
body{font:12px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:40px 48px}
.co{font-weight:bold;font-size:15px;margin:0 0 40px}h1{font-size:20px;font-weight:normal;color:#3d8dbd;margin:0 0 12px}
.meta{display:flex;justify-content:space-between;margin-bottom:24px}.lbl{color:#777;font-size:11px;text-transform:uppercase}
.kv{display:grid;grid-template-columns:auto auto;column-gap:48px}
table{width:100%;border-collapse:collapse}th{background:#dde9f2;color:#3d8dbd;font-weight:normal;font-size:11px;text-transform:uppercase;text-align:left;padding:8px 6px}
td{padding:12px 6px;border-bottom:1px dashed #aaa}.n{text-align:right}th.n{text-align:right}
.tot{width:45%;margin:0 0 0 auto;border-collapse:collapse}.tot td{padding:12px 6px;border-bottom:1px dashed #aaa}.tot .lbl{border:0}
.due td:last-child{font-size:16px;font-weight:bold}
</style></head><body>
<p class="co">${escape(companyName)}</p>
<h1>SALES RECEIPT</h1>
<div class="meta"><div><div class="lbl">Bill to</div>${multiline(billTo)}</div>
<div class="kv"><span class="lbl">Sales</span><span>${escape(number)}</span><span class="lbl">Date</span><span>${usDate(txn.transactionDate)}</span></div></div>
<table><thead><tr><th>Service</th><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot"><tr><td class="lbl">TOTAL</td><td class="n">${num(total)}</td></tr><tr class="due"><td class="lbl">BALANCE DUE</td><td class="n">$0.00</td></tr></table>
</body></html>`;
}

export function transactionPrintHtml(txn: Transaction, accounts: Account[], companyName: string, layout: "document" | "check" = "document", productNames: ReadonlyMap<string, string> = new Map(), checkSettings: CheckPrintSettings = DEFAULT_CHECK_SETTINGS): string {
  if (txn.type === "SALES_RECEIPT" && layout === "document") return salesReceiptHtml(txn, accounts, companyName, productNames);
  const accountName = (id: string) => accounts.find((account) => account.id === id)?.name ?? "";
  const source = txn.type === "JOURNAL_ENTRY" ? undefined : txn.postings.find((p) => p.accountId === txn.sourceAccountId);
  const total = source ? source.amount : txn.postings.filter((p) => p.type === "DEBIT").reduce((sum, p) => sum + p.amount, 0);
  // With a paying or deposit account, list the other lines (a line on its own side, like cash back, is negative).
  const lines = source
    ? table(
        ["Account", "Description", "Amount"],
        txn.postings.filter((p) => p !== source).map((p) => [accountName(p.accountId), p.description ?? "", money(p.type === source.type ? -p.amount : p.amount)]),
        [2]
      )
    : table(
        ["Account", "Debits", "Credits", "Description", "Name"],
        txn.postings.map((p) => [accountName(p.accountId), p.type === "DEBIT" ? money(p.amount) : "", p.type === "CREDIT" ? money(p.amount) : "", p.description ?? "", p.details?.name ?? ""]),
        [1, 2]
      );
  const address = txn.details?.mailing ?? txn.details?.billing ?? "";
  const number = txn.details?.number ?? txn.referenceNumber ?? "";
  const field = (label: string, value: string | undefined) => (value ? `<p><b>${label}:</b> ${multiline(value)}</p>` : "");

  // Voucher checks have two stubs under the check: the same details to keep for the records.
  const voucherStub = `<section class="stub"><p><b>${usDate(txn.transactionDate)}</b> &nbsp; ${escape(txn.payee ?? "")} &nbsp; <b>${escape(money(total))}</b></p><p>${escape(number ? `Check ${number}` : "")} ${txn.memo ? escape(txn.memo) : ""}</p></section>`;
  const check =
    layout === "check"
      ? `<section class="check">
<p class="right">${usDate(txn.transactionDate)}</p>
<p class="line"><span>Pay to the order of&nbsp; <b>${escape(txn.payee ?? "")}</b></span><b>**${escape(money(total).slice(1))}</b></p>
<p class="line"><span>${escape(amountInWords(total))}</span><span>Dollars</span></p>
<p>${multiline(address)}</p>
<p>${txn.memo ? `Memo: ${escape(txn.memo)}` : ""}</p>
</section>${checkSettings.checkType === "voucher" ? voucherStub : ""}${checkSettings.checkType === "voucher" ? voucherStub : ""}`
      : "";

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(TITLES[txn.type] ?? "Transaction")}${number ? ` ${escape(number)}` : ""}</title>
<style>
body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:32px}
h1{font-size:22px;margin:0}header{display:flex;justify-content:space-between;margin-bottom:20px}
table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #ccc;padding:6px 8px;text-align:left}
.n,.right{text-align:right}.total{text-align:right;font-size:15px;margin-top:12px}
.check{height:3in;border-bottom:1px dashed #999;margin-bottom:24px;position:relative;left:${checkSettings.offsetXmm}mm;top:${checkSettings.offsetYmm}mm}.stub{height:2.6in;border-bottom:1px dashed #999;margin-bottom:12px}.line{display:flex;justify-content:space-between;border-bottom:1px solid #999;padding-bottom:2px}
</style></head><body>
${check}
<header><div><h1>${escape(TITLES[txn.type] ?? "Transaction")}</h1>${escape(companyName)}</div>
<div class="right">${number ? `No. ${escape(number)}<br>` : ""}Date ${usDate(txn.transactionDate)}</div></header>
${field(source?.type === "DEBIT" ? "Received from" : "Payee", txn.payee)}
${layout === "check" ? "" : field("Address", address)}
${field(source ? "Account" : "", source ? accountName(source.accountId) : undefined)}
${field("Payment method", txn.paymentMethod)}
${lines}
<p class="total"><b>Total ${escape(money(total))}</b></p>
${field("Memo", txn.memo)}
</body></html>`;
}

/** A packing slip: who it ships to, the number and date, and what is in the box. No prices. */
export function packingSlipHtml(txn: Transaction, accounts: Account[], companyName: string, productNames: ReadonlyMap<string, string> = new Map()): string {
  const source = txn.postings.find((p) => p.accountId === txn.sourceAccountId);
  const lines = txn.type === "SALES_RECEIPT" ? txn.postings.filter((p) => p !== source && p.type !== source?.type) : txn.postings.filter((p) => p.type === "CREDIT");
  const number = txn.details?.number ?? txn.referenceNumber ?? "";
  const shipTo = [txn.payee ?? "", txn.details?.shipping ?? txn.details?.billing ?? ""].filter(Boolean).join("\n");
  const rows = lines
    .map((p) => {
      const item = (p.details?.productId && productNames.get(p.details.productId)) || accounts.find((a) => a.id === p.accountId)?.name || "";
      return `<tr><td>${escape(item)}</td><td>${escape(p.description ?? "")}</td><td class="n">${escape(p.details?.qty ?? "")}</td></tr>`;
    })
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Packing slip${number ? ` ${escape(number)}` : ""}</title>
<style>
body{font:12px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:40px 48px}
.co{font-weight:bold;font-size:15px;margin:0 0 32px}h1{font-size:20px;font-weight:normal;margin:0 0 12px}
.meta{display:flex;justify-content:space-between;margin-bottom:24px}.lbl{color:#777;font-size:11px;text-transform:uppercase}
.kv{display:grid;grid-template-columns:auto auto;column-gap:48px}
table{width:100%;border-collapse:collapse}th{background:#eee;font-weight:normal;font-size:11px;text-transform:uppercase;text-align:left;padding:8px 6px}
td{padding:12px 6px;border-bottom:1px dashed #aaa}.n{text-align:right}th.n{text-align:right}
</style></head><body>
<p class="co">${escape(companyName)}</p>
<h1>PACKING SLIP</h1>
<div class="meta"><div><div class="lbl">Ship to</div>${multiline(shipTo)}</div>
<div class="kv"><span class="lbl">No.</span><span>${escape(number)}</span><span class="lbl">Date</span><span>${usDate(txn.transactionDate)}</span></div></div>
<table><thead><tr><th>Item</th><th>Description</th><th class="n">Qty</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`;
}

export type RemittanceLine = { number: string; date: string; amount: number };

/** QBO's remittance advice: tells a vendor which of their bills a payment covers. */
export function remittanceAdviceHtml(txn: Transaction, companyName: string, lines: RemittanceLine[]): string {
  const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const reference = txn.referenceNumber ?? "";
  const rows = lines.map((line) => `<tr><td>${escape(line.number ? `Bill # ${line.number}` : "Bill")}</td><td>${usDate(line.date)}</td><td class="n">${num(line.amount)}</td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Remittance advice${reference ? ` ${escape(reference)}` : ""}</title>
<style>
body{font:12px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:40px 48px}
.co{font-weight:bold;font-size:15px;margin:0 0 32px}h1{font-size:20px;font-weight:normal;margin:0 0 12px}
.meta{display:flex;justify-content:space-between;margin-bottom:24px}.lbl{color:#777;font-size:11px;text-transform:uppercase}
.kv{display:grid;grid-template-columns:auto auto;column-gap:48px}
table{width:100%;border-collapse:collapse}th{background:#eee;font-weight:normal;font-size:11px;text-transform:uppercase;text-align:left;padding:8px 6px}
td{padding:12px 6px;border-bottom:1px dashed #aaa}.n{text-align:right}th.n{text-align:right}.tot td{font-weight:bold;border-bottom:0}
</style></head><body>
<p class="co">${escape(companyName)}</p>
<h1>REMITTANCE ADVICE</h1>
<div class="meta"><div><div class="lbl">Paid to</div>${multiline(txn.payee ?? "")}</div>
<div class="kv"><span class="lbl">Payment no.</span><span>${escape(reference)}</span><span class="lbl">Date</span><span>${usDate(txn.transactionDate)}</span></div></div>
<table><thead><tr><th>Description</th><th>Bill date</th><th class="n">Amount paid</th></tr></thead><tbody>${rows}<tr class="tot"><td colspan="2">TOTAL</td><td class="n">${num(total)}</td></tr></tbody></table>
${txn.memo ? `<p><span class="lbl">Memo</span><br>${multiline(txn.memo)}</p>` : ""}
</body></html>`;
}

export type BillFormPrint = { vendorName: string; billNo: string; billDate: string; dueDate: string; memo: string; total: number; lines: { category: string; description: string; amount: number }[] };

/** The bill as typed in the pop-up form, for its Print link. */
export function billFormPrintHtml(bill: BillFormPrint): string {
  const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rows = bill.lines.map((l) => `<tr><td>${escape(l.category)}</td><td>${escape(l.description)}</td><td class="n">${num(l.amount)}</td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Bill${bill.billNo ? ` ${escape(bill.billNo)}` : ""}</title>
<style>
body{font:12px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:40px 48px}
h1{font-size:20px;font-weight:normal;margin:0 0 12px}
.meta{display:flex;justify-content:space-between;margin-bottom:24px}.lbl{color:#777;font-size:11px;text-transform:uppercase}
.kv{display:grid;grid-template-columns:auto auto;column-gap:48px}
table{width:100%;border-collapse:collapse}th{background:#eee;font-weight:normal;font-size:11px;text-transform:uppercase;text-align:left;padding:8px 6px}
td{padding:10px 6px;border-bottom:1px dashed #aaa}.n{text-align:right}th.n{text-align:right}.tot td{font-weight:bold;border-bottom:0}
</style></head><body>
<h1>BILL</h1>
<div class="meta"><div><div class="lbl">Vendor</div>${escape(bill.vendorName)}</div>
<div class="kv"><span class="lbl">Bill no.</span><span>${escape(bill.billNo)}</span><span class="lbl">Bill date</span><span>${usDate(bill.billDate)}</span><span class="lbl">Due date</span><span>${usDate(bill.dueDate)}</span></div></div>
<table><thead><tr><th>Category</th><th>Description</th><th class="n">Amount</th></tr></thead><tbody>${rows}<tr class="tot"><td colspan="2">TOTAL</td><td class="n">${num(bill.total)}</td></tr></tbody></table>
${bill.memo ? `<p><span class="lbl">Memo</span><br>${multiline(bill.memo)}</p>` : ""}
</body></html>`;
}

/** Prints through a hidden frame, so no pop-up window is needed. */
export function printHtml(html: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    view.onafterprint = () => frame.remove();
    view.focus();
    view.print();
  };
  // RIGHTTOOL #44 RightTool Custom Prints
  const { printHeader, printFooter } = loadOptions();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const withText = html
    .replace(/<body([^>]*)>/i, (m) => (printHeader.trim() ? `${m}<p style="text-align:center;font:600 14px sans-serif;margin:0 0 12px">${esc(printHeader.trim())}</p>` : m))
    .replace(/<\/body>/i, (m) => (printFooter.trim() ? `<p style="text-align:center;font:12px sans-serif;margin:16px 0 0">${esc(printFooter.trim())}</p>${m}` : m));
  frame.srcdoc = withText;
  document.body.appendChild(frame);
}
