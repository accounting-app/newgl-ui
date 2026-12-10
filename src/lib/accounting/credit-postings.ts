export type CreditKind = "creditmemo" | "vendorcredit" | "cccredit" | "paydown";

type Posting = { accountId: string; type: "DEBIT" | "CREDIT"; amount: number; description?: string };

/**
 * The journal lines for each credit.
 * - creditmemo: income lines debited, receivables credited (the customer owes less)
 * - vendorcredit: payables debited (we owe less), expense lines credited
 * - cccredit: the card debited (balance down), expense lines credited
 * - paydown: the card debited, the bank credited
 * `control` is receivables, payables or the card, depending on the kind.
 */
export function creditPostings(
  kind: CreditKind,
  input: { control: string; bankId: string; lines: { accountId: string; amountCents: number; description?: string }[]; totalCents: number }
): Posting[] {
  const total = input.totalCents / 100;
  if (kind === "paydown") {
    return [
      { accountId: input.control, type: "DEBIT", amount: total },
      { accountId: input.bankId, type: "CREDIT", amount: total }
    ];
  }
  const lines = input.lines.map((l) => ({ accountId: l.accountId, amount: l.amountCents / 100, ...(l.description ? { description: l.description } : {}) }));
  if (kind === "creditmemo") {
    return [...lines.map((l) => ({ ...l, type: "DEBIT" as const })), { accountId: input.control, type: "CREDIT", amount: total }];
  }
  return [{ accountId: input.control, type: "DEBIT", amount: total }, ...lines.map((l) => ({ ...l, type: "CREDIT" as const }))];
}
