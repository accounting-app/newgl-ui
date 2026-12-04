"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CONTACTS_CHANGED_EVENT } from "@/lib/hooks/contacts-changed";
import { payableBalanceByPayee, payableEntries } from "@/lib/accounting/vendor-balance";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

/** What is owed to each vendor, from the Accounts Payable entries in the ledger (see vendor-balance). */
export function usePayableBalances() {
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
  const payable = useMemo(() => new Set(accounts.filter((a) => a.category === "ACCOUNTS_PAYABLE").map((a) => a.id)), [accounts]);
  const balances = useMemo(() => payableBalanceByPayee(txns, (id) => payable.has(id)), [txns, payable]);
  /** The entries behind one vendor's balance, for showing how it is worked out. */
  const entriesFor = (vendorName: string) => payableEntries(txns, (id) => payable.has(id), vendorName);
  return { balances, entriesFor };
}
