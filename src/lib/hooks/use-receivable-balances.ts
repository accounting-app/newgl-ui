"use client";

import { useEffect, useMemo, useState } from "react";
import { payableBalanceByPayee, payableEntries } from "@/lib/accounting/vendor-balance";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

/** What each customer owes you, from the Accounts Receivable entries in the ledger (the AR mirror of usePayableBalances). */
export function useReceivableBalances() {
  const services = useMemo(() => getServiceContainer(), []);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    services.transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([]));
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  const receivable = useMemo(() => new Set(accounts.filter((a) => a.category === "ACCOUNTS_RECEIVABLE").map((a) => a.id)), [accounts]);
  const balances = useMemo(() => payableBalanceByPayee(txns, (id) => receivable.has(id), "DEBIT"), [txns, receivable]);
  const entriesFor = (customerName: string) => payableEntries(txns, (id) => receivable.has(id), customerName, "DEBIT");
  return { balances, entriesFor };
}
