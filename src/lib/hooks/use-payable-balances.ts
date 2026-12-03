"use client";

import { useEffect, useMemo, useState } from "react";
import { payableBalanceByPayee } from "@/lib/accounting/vendor-balance";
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
  const balances = useMemo(() => {
    const payable = new Set(accounts.filter((a) => a.category === "ACCOUNTS_PAYABLE").map((a) => a.id));
    return payableBalanceByPayee(txns, (id) => payable.has(id));
  }, [txns, accounts]);
  return { balances };
}
