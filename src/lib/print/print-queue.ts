import { DEFAULT_CHECK_SETTINGS, type CheckPrintSettings } from "@/lib/print/check-settings";
import { transactionPrintHtml } from "@/lib/print/transaction-print";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

/** The account a check is drawn on. A bill payment made from Pay bills names it only on its credit line. */
export const checkAccountId = (txn: Transaction) => txn.sourceAccountId ?? txn.postings.find((p) => p.type === "CREDIT")?.accountId ?? "";

/** Checks and bill payments marked "Print later" that are still waiting, oldest first. */
export function checksToPrint(transactions: Transaction[]): Transaction[] {
  return transactions
    .filter((txn) => txn.status === "POSTED" && txn.details?.printLater === "1")
    .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
}

/** `count` check numbers from `start`, keeping its leading zeros. */
export function checkNumbers(start: string, count: number): string[] {
  const digits = start.trim();
  return Array.from({ length: count }, (_, i) => String(Number(digits) + i).padStart(digits.length, "0"));
}

/** All the checks in one print job, each starting on its own page. */
export function checksPrintHtml(checks: Transaction[], numbers: string[], accounts: Account[], companyName: string, settings: CheckPrintSettings = DEFAULT_CHECK_SETTINGS): string {
  const pages = checks.map((txn, i) => transactionPrintHtml({ ...txn, sourceAccountId: checkAccountId(txn), referenceNumber: numbers[i] }, accounts, companyName, "check", new Map(), settings));
  if (pages.length === 0) return "";
  const body = (html: string) => html.slice(html.indexOf("<body>") + 6, html.lastIndexOf("</body>"));
  const head = pages[0]!.slice(0, pages[0]!.indexOf("<body>") + 6);
  return `${head}${pages.map(body).join('<div style="break-before:page"></div>')}</body></html>`;
}
