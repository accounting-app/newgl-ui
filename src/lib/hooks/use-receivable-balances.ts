"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CONTACTS_CHANGED_EVENT } from "@/lib/hooks/contacts-changed";
import { payableBalanceByPayee, payableEntries } from "@/lib/accounting/vendor-balance";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

/** What each customer owes you, from the Accounts Receivable entries in the ledger (the AR mirror of usePayableBalances). */
export function useReceivableBalances() {
  const services = useMemo(() => getServiceContainer(), []);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const load = useCallback(() => {
    services.transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([]));
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  useEffect(load, [load]);
  // A contact was added, edited (an opening balance posts to the ledger) or merged: read the entries again.
  useEffect(() => {
    window.addEventListener(CONTACTS_CHANGED_EVENT, load);
    return () => window.removeEventListener(CONTACTS_CHANGED_EVENT, load);
  }, [load]);
  const receivable = useMemo(() => new Set(accounts.filter((a) => a.category === "ACCOUNTS_RECEIVABLE").map((a) => a.id)), [accounts]);
  const balances = useMemo(() => payableBalanceByPayee(txns, (id) => receivable.has(id), "DEBIT"), [txns, receivable]);
  const entriesFor = (customerName: string) => payableEntries(txns, (id) => receivable.has(id), customerName, "DEBIT");
  return { balances, entriesFor };
}
