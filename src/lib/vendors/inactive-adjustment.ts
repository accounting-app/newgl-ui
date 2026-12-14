import type { Account } from "@/modules/accounting/domain/models";
import { findPayableAccount, findReceivableAccount } from "@/lib/accounting/receivables";
import { applyBillPayment } from "@/lib/services/bills-service";
import { applyInvoicePayment } from "@/lib/services/invoices-service";

export type ContactKind = "vendor" | "customer";

/** An open invoice or bill of the contact, to be closed by the adjusting entry. */
export type OpenDocument = { id: string; openBalance: number; dueDate: string };

/**
 * The journal lines that clear a balance against Retained Earnings. For a vendor a positive balance is what
 * we owe; for a customer it is what they owe us.
 */
export function inactiveAdjustment(accounts: Account[], balance: number, kind: ContactKind = "vendor"): { postings: { accountId: string; type: "DEBIT" | "CREDIT"; amount: number }[] } | { problem: string } {
  const amount = Math.round(Math.abs(balance) * 100) / 100;
  if (amount <= 0) return { problem: "There is no balance to adjust." };
  const control = kind === "vendor" ? findPayableAccount(accounts) : findReceivableAccount(accounts);
  const equity = accounts.find((a) => a.category === "EQUITY" && a.name === "Retained Earnings" && a.status === "ACTIVE") ?? accounts.find((a) => a.category === "EQUITY" && /retained earnings/i.test(a.name));
  if (!control) return { problem: `There is no Accounts ${kind === "vendor" ? "Payable" : "Receivable"} account to adjust.` };
  if (!equity) return { problem: "There is no Retained Earnings account to use as the other side." };
  // Payables are lowered by a debit, receivables by a credit.
  const lowers = kind === "vendor" ? "DEBIT" : "CREDIT";
  const raises = kind === "vendor" ? "CREDIT" : "DEBIT";
  return {
    postings: [
      { accountId: control.id, type: balance > 0 ? lowers : raises, amount },
      { accountId: equity.id, type: balance > 0 ? raises : lowers, amount }
    ]
  };
}

type Posts = { transactionService: { createTransaction: (input: never) => Promise<{ id: string }>; postTransaction: (id: string) => Promise<unknown> } };

/** How much of the entry goes to each open document, oldest due date first. */
export function spreadOverDocuments(amount: number, documents: OpenDocument[]): { id: string; amount: number }[] {
  let left = Math.round(amount * 100);
  const result: { id: string; amount: number }[] = [];
  for (const document of [...documents].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
    const part = Math.min(left, Math.round(document.openBalance * 100));
    if (part <= 0) continue;
    result.push({ id: document.id, amount: part / 100 });
    left -= part;
  }
  return result;
}

/** Posts the adjusting journal entry for a vendor or customer made inactive and closes their open bills or invoices with it. Returns a message when it could not, otherwise null. */
export async function clearContactBalance(
  services: unknown,
  accounts: Account[],
  kind: ContactKind,
  name: string,
  balance: number,
  today: string,
  documents: OpenDocument[] = []
): Promise<string | null> {
  const plan = inactiveAdjustment(accounts, balance, kind);
  if ("problem" in plan) return plan.problem;
  const { transactionService } = services as Posts;
  const entry = await transactionService.createTransaction({
    type: "JOURNAL_ENTRY",
    transactionDate: today,
    payee: name,
    memo: `Adjusting entry: ${name} made inactive`,
    accountLabel: "Retained Earnings",
    postings: plan.postings.map((p) => ({ ...p, details: { name } }))
  } as never);
  await transactionService.postTransaction(entry.id);
  if (balance > 0) {
    const apply = kind === "vendor" ? applyBillPayment : applyInvoicePayment;
    for (const part of spreadOverDocuments(balance, documents)) await apply(part.id, { paymentTransactionId: entry.id, amount: part.amount });
  }
  return null;
}

export function clearVendorBalance(services: unknown, accounts: Account[], vendorName: string, balance: number, today: string, openBills: OpenDocument[] = []): Promise<string | null> {
  return clearContactBalance(services, accounts, "vendor", vendorName, balance, today, openBills);
}
