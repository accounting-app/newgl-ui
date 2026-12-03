"use client";

import { useEffect, useMemo, useState } from "react";
import { payableBalanceByPayee, payableEntries } from "@/lib/accounting/vendor-balance";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account, Transaction } from "@/modules/accounting/domain/models";

/** What is owed to each vendor, from the Accounts Payable entries in the ledger (see vendor-balance). */
export function usePayableBalances() {
  const services = useMemo(() => getServiceContainer(), []);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    services.transactionService.listTransactions({ status: "POSTED" }).then(setTxns).catch(() => setTxns([]));
    services.accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [services]);
  const payable = useMemo(() => new Set(accounts.filter((a) => a.category === "ACCOUNTS_PAYABLE").map((a) => a.id)), [accounts]);
  const balances = useMemo(() => payableBalanceByPayee(txns, (id) => payable.has(id)), [txns, payable]);
  /** The entries behind one vendor's balance, for showing how it is worked out. */
  const entriesFor = (vendorName: string) => payableEntries(txns, (id) => payable.has(id), vendorName);
  return { balances, entriesFor };
}
