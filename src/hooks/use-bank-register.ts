"use client";

import { localTodayIso } from "@/shared/utils/date";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { ledgerEventBus } from "@/shared/event-bus";
import type {
  Account,
  ImportTransactionsInput,
  ImportTransactionsResult,
  LedgerPosting,
  ReconcileStatus,
  RegisterEntry,
  Transaction
} from "@/modules/accounting/domain/models";
import {
  isAccountFieldDisabledForTransactionType,
  getSupportedTransactionTypesForAccount,
  isInflowTransactionType,
  isOutflowTransactionType,
  isRegisterAccountCategory,
  toDomainTransactionType
} from "@/modules/accounting/presentation/transaction-type-policy";
import { findPayableAccount, findReceivableAccount } from "@/lib/accounting/receivables";
import { generateNextRefNumber } from "@/modules/accounting/domain/accounting-reports";
import { nextCheckNumber, nextJournalNumber, nextSalesReceiptNumber } from "@/lib/accounting/next-check-number";
import type { BatchRegisterEntryUpdate } from "@/modules/accounting/application/contracts";
import { nextAccountCode } from "@/lib/accounting/next-account-code";
import type {
  BankRegisterTransactionTypeId,
  BankRegisterTransactionTypeOption
} from "@/modules/accounting/presentation/transaction-type-policy";

export type DraftTransactionForm = {
  transactionTypeId: BankRegisterTransactionTypeId;
  transactionTypeLabel: string;
  date: string;
  refNo: string;
  payee: string;
  accountTypeId: string;
  memo: string;
  payment: string;
  deposit: string;
  reconcileStatus: ReconcileStatus;
};

export type DraftTransactionErrors = Partial<
  Record<"date" | "payee" | "accountTypeId" | "payment" | "deposit" | "amount" | "form", string>
>;

// A register row's category side can be split across multiple accounts
// (PLAINGL_FEATURES_TO_IMPLEMENT.md #5) instead of the usual single
// accountTypeId -- the register's own account (selectedAccountId) always
// stays a single posting for the full amount; only the offset side splits.
export type DraftSplitLine = {
  clientId: string;
  accountId: string;
  amount: string;
};

export type InlineEntryEditorInput = {
  date: string;
  refNo: string;
  payee: string;
  accountTypeId: string;
  memo: string;
  payment: string;
  deposit: string;
  reconcileStatus: ReconcileStatus;
};

/** The edit row's ✓ cell cycles all three, as in QBO: blank -> C -> R -> blank. */
export function nextEditorReconcileStatus(current: ReconcileStatus): ReconcileStatus {
  if (current === "") return "C";
  return current === "C" ? "R" : "";
}

export function nextReconcileStatus(current: ReconcileStatus): ReconcileStatus {
  if (current === "") return "C";
  // "R" is only ever set by finishing a reconciliation, never by hand.
  return "";
}

let splitLineIdCounter = 0;
function newSplitLine(): DraftSplitLine {
  splitLineIdCounter += 1;
  return { clientId: `split-line-${splitLineIdCounter}`, accountId: "", amount: "" };
}

function findCounterpartyAccount(
  accounts: Account[],
  selectedAccountId: string,
  preferredNames: string[]
): Account | undefined {
  return (
    preferredNames
      .map((name) => accounts.find((account) => account.name === name))
      .find((account): account is Account => Boolean(account && account.id !== selectedAccountId)) ??
    accounts.find((account) => account.id !== selectedAccountId)
  );
}

export function useBankRegister() {
  const services = useMemo(() => getServiceContainer(), []);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [selectedTransactionType, setSelectedTransactionType] =
    useState<BankRegisterTransactionTypeId>("CHECK");
  const [draftTransaction, setDraftTransaction] = useState<DraftTransactionForm | null>(null);
  const [draftSplits, setDraftSplits] = useState<DraftSplitLine[]>([]);
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [draftErrors, setDraftErrors] = useState<DraftTransactionErrors>({});
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [entries, setEntries] = useState<RegisterEntry[]>([]);
  const [existingRefNumbers, setExistingRefNumbers] = useState<string[]>([]);
  const [journalNumber, setJournalNumber] = useState("1");
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [selectedPostings, setSelectedPostings] = useState<LedgerPosting[]>([]);
  const [error, setError] = useState<string | null>(null);
  const selectedAccount = useMemo(
    () => accounts.find((account) => account.id === selectedAccountId),
    [accounts, selectedAccountId]
  );
  const availableTransactionTypes = useMemo<BankRegisterTransactionTypeOption[]>(
    () => getSupportedTransactionTypesForAccount(selectedAccount),
    [selectedAccount]
  );
  const generalBalance = useMemo(() => {
    if (entries.length > 0) {
      return entries[0].runningBalance;
    }
    if (selectedAccount) {
      return selectedAccount.currentBalance;
    }
    return 0;
  }, [entries, selectedAccount]);

  const refreshAccounts = useCallback(async () => {
    const accountList = await services.accountService.listAccounts();
    setAccounts(accountList);
    if (accountList.length > 0) {
      const firstRegisterAccount =
        accountList.find((account) => isRegisterAccountCategory(account.category)) ?? accountList[0];
      // Functional update, not a read of selectedAccountId: this call can still
      // be in flight (React runs effects twice in dev, and ledger events
      // trigger more) when a deep link like /register?accountId=... has
      // already picked an account, and a stale closure that saw "no
      // selection" would overwrite that pick with the default.
      setSelectedAccountId((current) => current || firstRegisterAccount.id);
    }
  }, [services.accountService]);

  const refreshEntries = useCallback(async () => {
    if (!selectedAccountId) {
      setEntries([]);
      return;
    }
    const registerEntries = await services.registerService.listRegisterEntries(selectedAccountId);
    setEntries(registerEntries);
  }, [selectedAccountId, services.registerService]);

  const refreshRefNumbers = useCallback(async () => {
    const transactions = await services.transactionService.listTransactions();
    setJournalNumber(nextJournalNumber(transactions));
    setExistingRefNumbers(
      transactions
        .map((transaction) => transaction.referenceNumber)
        .filter((reference): reference is string => Boolean(reference))
    );
  }, [services.transactionService]);

  useEffect(() => {
    refreshAccounts().catch((value: unknown) => {
      setError(value instanceof Error ? value.message : "Failed to load accounts.");
    });
  }, [refreshAccounts]);

  useEffect(() => {
    refreshEntries().catch((value: unknown) => {
      setError(value instanceof Error ? value.message : "Failed to load register entries.");
    });
  }, [refreshEntries]);

  useEffect(() => {
    refreshRefNumbers().catch(() => undefined);
  }, [refreshRefNumbers]);

  useEffect(() => {
    const unsubscribe = ledgerEventBus.subscribe("*", () => {
      refreshAccounts().catch(() => undefined);
      refreshEntries().catch(() => undefined);
      refreshRefNumbers().catch(() => undefined);
    });
    return unsubscribe;
  }, [refreshAccounts, refreshEntries, refreshRefNumbers]);

  useEffect(() => {
    const selectedSupported = availableTransactionTypes.some(
      (transactionType) => transactionType.id === selectedTransactionType
    );
    if (!selectedSupported && availableTransactionTypes.length > 0) {
      setSelectedTransactionType(availableTransactionTypes[0].id);
    }
  }, [availableTransactionTypes, selectedTransactionType]);

  useEffect(() => {
    setDraftTransaction(null);
    setDraftErrors({});
  }, [selectedAccountId]);

  const startDraftTransaction = useCallback(
    (transactionTypeId: BankRegisterTransactionTypeId) => {
      if (!selectedAccountId) {
        setError("Select an account first.");
        return;
      }
      const selectedTypeLabel =
        availableTransactionTypes.find((option) => option.id === transactionTypeId)?.label ??
        transactionTypeId.replaceAll("_", " ");
      setSelectedTransactionType(transactionTypeId);
      void refreshRefNumbers();
      setDraftTransaction({
        transactionTypeId,
        transactionTypeLabel: selectedTypeLabel,
        date: localTodayIso(),
        // A check gets the account's next check number; either way the field stays editable.
        refNo:
          transactionTypeId === "CHECK" || transactionTypeId === "BILL_PAYMENT"
            ? nextCheckNumber(entries)
            : transactionTypeId === "SALES_RECEIPT"
              ? nextSalesReceiptNumber(entries)
              : transactionTypeId === "JOURNAL_ENTRY"
                ? journalNumber
                : transactionTypeId === "DEPOSIT" || transactionTypeId === "RECEIVE_PAYMENT" || transactionTypeId === "EXPENSE"
                ? ""
                : generateNextRefNumber(existingRefNumbers),
        payee: "",
        accountTypeId: "",
        memo: "",
        payment: "",
        deposit: "",
        reconcileStatus: ""
      });
      setDraftSplits([]);
      setIsSplitMode(false);
      setDraftErrors({});
      setError(null);
    },
    [availableTransactionTypes, entries, existingRefNumbers, journalNumber, refreshRefNumbers, selectedAccountId]
  );

  const toggleSplitMode = useCallback(() => {
    const next = !isSplitMode;
    setIsSplitMode(next);
    setDraftSplits(next ? [newSplitLine(), newSplitLine()] : []);
    setDraftErrors((current) => ({ ...current, accountTypeId: undefined, amount: undefined, form: undefined }));
  }, [isSplitMode]);

  const addDraftSplitLine = useCallback(() => {
    setDraftSplits((current) => [...current, newSplitLine()]);
  }, []);

  const removeDraftSplitLine = useCallback((clientId: string) => {
    setDraftSplits((current) => (current.length <= 2 ? current : current.filter((line) => line.clientId !== clientId)));
  }, []);

  const updateDraftSplitLine = useCallback((clientId: string, patch: Partial<Omit<DraftSplitLine, "clientId">>) => {
    setDraftSplits((current) => current.map((line) => (line.clientId === clientId ? { ...line, ...patch } : line)));
    setDraftErrors((current) => ({ ...current, amount: undefined, form: undefined }));
  }, []);

  const updateDraftField = useCallback(
    (field: keyof Omit<DraftTransactionForm, "transactionTypeId" | "transactionTypeLabel">, value: string) => {
      setDraftTransaction((current) => (current ? { ...current, [field]: value } : current));
      setDraftErrors((current) => ({ ...current, [field]: undefined, amount: undefined, form: undefined }));
    },
    []
  );

  const cancelDraftTransaction = useCallback(() => {
    setDraftTransaction(null);
    setDraftSplits([]);
    setIsSplitMode(false);
    setDraftErrors({});
  }, []);

  const selectTransaction = useCallback(
    async (transactionId: string) => {
      try {
        const detail = await services.registerService.getTransactionDetail(transactionId);
        setSelectedTransaction(detail.transaction);
        setSelectedPostings(detail.postings);
        setError(null);
      } catch (value: unknown) {
        setError(value instanceof Error ? value.message : "Unable to load transaction detail.");
      }
    },
    [services.registerService]
  );

  const saveDraftTransaction = useCallback(async () => {
    if (!draftTransaction || !selectedAccountId || isSavingDraft) {
      return;
    }

    const payment = Number(draftTransaction.payment || 0);
    const deposit = Number(draftTransaction.deposit || 0);
    const amount = deposit > 0 ? deposit : payment;
    const isAccountFieldDisabled = isAccountFieldDisabledForTransactionType(
      draftTransaction.transactionTypeId
    );
    // Splits replace the register's own account (fine, always self-excluded)
    // instead of TRANSFER, which is inherently one account to another and
    // doesn't have a "category" side to split.
    const useSplits = isSplitMode && draftTransaction.transactionTypeId !== "TRANSFER";
    const validSplits = draftSplits.filter((line) => line.accountId && Number(line.amount) > 0);
    const errors: DraftTransactionErrors = {};

    if (!draftTransaction.date) {
      errors.date = "Date is required.";
    }
    if (!isAccountFieldDisabled && !useSplits && !draftTransaction.accountTypeId) {
      errors.accountTypeId = "Select an account.";
    }
    if (!isAccountFieldDisabled && !useSplits && draftTransaction.accountTypeId === selectedAccountId) {
      errors.accountTypeId = "An account can't be its own offset account.";
    }
    if (useSplits && validSplits.length < 2) {
      errors.form = "Add at least two split lines, each with an account and an amount.";
    }
    if (useSplits && validSplits.some((line) => line.accountId === selectedAccountId)) {
      errors.form = "A split line can't use the register's own account.";
    }
    if (useSplits && validSplits.length >= 2 && amount > 0) {
      const splitTotal = Math.round(validSplits.reduce((sum, line) => sum + Number(line.amount), 0) * 100) / 100;
      if (Math.round((splitTotal - amount) * 100) / 100 !== 0) {
        errors.form = `Splits must total ${amount.toFixed(2)} (currently ${splitTotal.toFixed(2)}).`;
      }
    }
    if (payment > 0 && deposit > 0) {
      errors.amount = "Use payment or deposit, not both.";
    }
    if (payment <= 0 && deposit <= 0) {
      errors.amount = "Enter payment or deposit.";
    }
    if (payment < 0 || deposit < 0) {
      errors.amount = "Amounts must be positive.";
    }
    if (isInflowTransactionType(draftTransaction.transactionTypeId) && payment > 0) {
      errors.payment = "This transaction type expects a deposit.";
    }
    if (isOutflowTransactionType(draftTransaction.transactionTypeId) && deposit > 0) {
      errors.deposit = "This transaction type expects a payment.";
    }

    if (Object.keys(errors).length > 0) {
      setDraftErrors(errors);
      return;
    }

    // These types stay blank when the field is empty rather than getting a TX- ref.
    const referenceNumber =
      draftTransaction.refNo.trim() ||
      (["CHECK", "DEPOSIT", "SALES_RECEIPT", "RECEIVE_PAYMENT", "EXPENSE", "JOURNAL_ENTRY", "BILL_PAYMENT"].includes(draftTransaction.transactionTypeId) ? undefined : generateNextRefNumber(existingRefNumbers));
    const domainTransactionType = toDomainTransactionType(draftTransaction.transactionTypeId);

    const selectedCounterparty = accounts.find(
      (account) => account.id !== selectedAccountId && account.id === draftTransaction.accountTypeId
    );

    try {
      setIsSavingDraft(true);
      if (draftTransaction.transactionTypeId === "TRANSFER") {
        const destination =
          selectedCounterparty ?? accounts.find((account) => account.id !== selectedAccountId);
        if (!destination) {
          setDraftErrors({ form: "Need at least two accounts for transfers." });
          return;
        }

        const selectedIsDestination = deposit > 0;
        await services.transactionService.createTransfer({
          transactionDate: draftTransaction.date,
          referenceNumber,
          memo: draftTransaction.memo.trim() || undefined,
          payee: draftTransaction.payee.trim() || undefined,
          accountLabel: destination.name,
          sourceAccountId: selectedAccountId,
          reconcileStatus: draftTransaction.reconcileStatus || undefined,
          postings: selectedIsDestination
            ? [
                { accountId: selectedAccountId, type: "DEBIT", amount },
                { accountId: destination.id, type: "CREDIT", amount }
              ]
            : [
                { accountId: destination.id, type: "DEBIT", amount },
                { accountId: selectedAccountId, type: "CREDIT", amount }
              ]
        });
      } else if (isInflowTransactionType(draftTransaction.transactionTypeId)) {
        // A received payment always comes out of Accounts Receivable (the row's Account is locked).
        let receivable = !useSplits && domainTransactionType === "RECEIVE_PAYMENT" ? findReceivableAccount(accounts) : undefined;
        if (!useSplits && domainTransactionType === "RECEIVE_PAYMENT" && !receivable) {
          receivable = await services.accountService.createAccount({ code: nextAccountCode(accounts), name: "Accounts Receivable", category: "ACCOUNTS_RECEIVABLE", currency: "USD" });
        }
        const incomeAccount = useSplits
          ? undefined
          : receivable ??
            selectedCounterparty ??
            (domainTransactionType === "SALES_RECEIPT"
              ? accounts.find((account) => account.category === "INCOME" && ["Services", "Sales"].includes(account.name)) ??
                accounts.find((account) => account.category === "INCOME")
              : undefined) ??
            findCounterpartyAccount(accounts, selectedAccountId, [
              "Personal income",
              "Owners investment",
              "Retained Earnings"
            ]);
        if (!useSplits && !incomeAccount) {
          setDraftErrors({ form: "Select an account for this transaction." });
          return;
        }
        const offsetPostings = useSplits
          ? validSplits.map((line) => ({
              accountId: line.accountId,
              type: "CREDIT" as const,
              amount: Number(line.amount)
            }))
          : [{ accountId: incomeAccount!.id, type: "CREDIT" as const, amount }];
        const accountLabel = useSplits ? "Split" : incomeAccount!.name;

        if (domainTransactionType === "DEPOSIT") {
          await services.transactionService.createDeposit({
            transactionDate: draftTransaction.date,
            referenceNumber,
            memo: draftTransaction.memo.trim() || undefined,
            payee: draftTransaction.payee.trim() || undefined,
            accountLabel,
            sourceAccountId: selectedAccountId,
            reconcileStatus: draftTransaction.reconcileStatus || undefined,
            postings: [{ accountId: selectedAccountId, type: "DEBIT", amount }, ...offsetPostings]
          });
        } else {
          const transaction = await services.transactionService.createTransaction({
            type: domainTransactionType,
            transactionDate: draftTransaction.date,
            referenceNumber,
            memo: draftTransaction.memo.trim() || undefined,
            payee: draftTransaction.payee.trim() || undefined,
            accountLabel,
            sourceAccountId: selectedAccountId,
            reconcileStatus: draftTransaction.reconcileStatus || undefined,
            postings: [{ accountId: selectedAccountId, type: "DEBIT", amount }, ...offsetPostings]
          });
          await services.transactionService.postTransaction(transaction.id);
        }
      } else {
        // A bill payment always goes into Accounts Payable (the row's Account is locked).
        // Not CC_BILL_PAYMENT, which pays a card rather than a vendor's bills.
        const paysBills = !useSplits && draftTransaction.transactionTypeId === "BILL_PAYMENT";
        let payable = paysBills ? findPayableAccount(accounts) : undefined;
        if (paysBills && !payable) {
          payable = await services.accountService.createAccount({ code: nextAccountCode(accounts), name: "Accounts Payable", category: "ACCOUNTS_PAYABLE", currency: "USD" });
        }
        const expenseOrOffset = useSplits
          ? undefined
          : payable ??
            selectedCounterparty ??
            findCounterpartyAccount(accounts, selectedAccountId, [
              "Personal expense",
              "Charitable donations",
              "Retained Earnings"
            ]);
        if (!useSplits && !expenseOrOffset) {
          setDraftErrors({ form: "Select an account for this transaction." });
          return;
        }
        const selectedPostingType: "DEBIT" | "CREDIT" = payment > 0 ? "CREDIT" : "DEBIT";
        const offsetPostingType: "DEBIT" | "CREDIT" = selectedPostingType === "CREDIT" ? "DEBIT" : "CREDIT";
        const offsetPostings = useSplits
          ? validSplits.map((line) => ({
              accountId: line.accountId,
              type: offsetPostingType,
              amount: Number(line.amount)
            }))
          : [{ accountId: expenseOrOffset!.id, type: offsetPostingType, amount }];
        const accountLabel = useSplits ? "Split" : expenseOrOffset!.name;
        const transaction = await services.transactionService.createTransaction({
          type: domainTransactionType,
          transactionDate: draftTransaction.date,
          referenceNumber,
          memo: draftTransaction.memo.trim() || undefined,
          payee: draftTransaction.payee.trim() || undefined,
          accountLabel,
          sourceAccountId: selectedAccountId,
          reconcileStatus: draftTransaction.reconcileStatus || undefined,
          // A journal entry lists the register's own account first, as QBO does.
          postings:
            domainTransactionType === "JOURNAL_ENTRY"
              ? [{ accountId: selectedAccountId, type: selectedPostingType, amount }, ...offsetPostings]
              : [...offsetPostings, { accountId: selectedAccountId, type: selectedPostingType, amount }]
        });
        await services.transactionService.postTransaction(transaction.id);
      }

      setDraftTransaction(null);
      setDraftSplits([]);
      setIsSplitMode(false);
      setDraftErrors({});
      setError(null);
      await Promise.all([refreshEntries(), refreshAccounts(), refreshRefNumbers()]);
    } catch (value: unknown) {
      setDraftErrors({
        form: value instanceof Error ? value.message : "Failed to create transaction."
      });
    } finally {
      setIsSavingDraft(false);
    }
  }, [
    accounts,
    draftTransaction,
    draftSplits,
    isSplitMode,
    existingRefNumbers,
    isSavingDraft,
    refreshAccounts,
    refreshEntries,
    refreshRefNumbers,
    selectedAccountId,
    services.accountService,
    services.transactionService
  ]);

  const addSelectedTransaction = useCallback(() => {
    startDraftTransaction(selectedTransactionType);
  }, [selectedTransactionType, startDraftTransaction]);

  const selectTransactionType = useCallback(
    (transactionTypeId: BankRegisterTransactionTypeId) => {
      setSelectedTransactionType(transactionTypeId);
      startDraftTransaction(transactionTypeId);
    },
    [startDraftTransaction]
  );

  const voidTransaction = useCallback(
    async (transactionId: string) => {
      try {
        await services.transactionService.voidTransaction(transactionId);
        setSelectedTransaction(null);
        setSelectedPostings([]);
        setError(null);
        await Promise.all([refreshEntries(), refreshAccounts(), refreshRefNumbers()]);
      } catch (value: unknown) {
        setError(value instanceof Error ? value.message : "Void failed.");
      }
    },
    [refreshAccounts, refreshEntries, refreshRefNumbers, services.transactionService]
  );

  const createJournalEntry = useCallback(
    async (input: {
      date: string;
      dueDate: string;
      referenceNumber: string;
      payee: string;
      memo: string;
      lines: { accountId: string; type: "DEBIT" | "CREDIT"; amount: number }[];
    }) => {
      const transaction = await services.transactionService.createTransaction({
        type: "JOURNAL_ENTRY",
        transactionDate: input.date,
        dueDate: input.dueDate.trim() || undefined,
        referenceNumber: input.referenceNumber.trim() || generateNextRefNumber(existingRefNumbers),
        memo: input.memo.trim() || undefined,
        payee: input.payee.trim() || undefined,
        postings: input.lines
      });
      await services.transactionService.postTransaction(transaction.id);
      await Promise.all([refreshEntries(), refreshAccounts(), refreshRefNumbers()]);
    },
    [existingRefNumbers, refreshAccounts, refreshEntries, refreshRefNumbers, services.transactionService]
  );

  /**
   * The Register's own "+ Add new" account picker (same idea as Payee's --
   * see payee-side-modal.tsx -- but real: this one actually creates a row
   * in the chart of accounts via the same service Chart of Accounts' own
   * "New account" form uses, rather than a client-side-only stand-in).
   */
  const createAccount = useCallback(
    async (input: { name: string; category: Account["category"]; subtype?: string; openingBalance?: number }): Promise<Account> => {
      const created = await services.accountService.createAccount({
        code: nextAccountCode(accounts),
        name: input.name,
        category: input.category,
        subtype: input.subtype,
        currency: "USD",
        openingBalance: input.openingBalance
      });
      await refreshAccounts();
      return created;
    },
    [accounts, refreshAccounts, services.accountService]
  );

  const importTransactions = useCallback(
    async (input: ImportTransactionsInput): Promise<ImportTransactionsResult> => {
      const result = await services.transactionService.importTransactions(input);
      await Promise.all([refreshEntries(), refreshAccounts(), refreshRefNumbers()]);
      return result;
    },
    [refreshAccounts, refreshEntries, refreshRefNumbers, services.transactionService]
  );

  const reverseTransaction = useCallback(
    async (transactionId: string) => {
      try {
        await services.transactionService.reverseTransaction(transactionId);
        setSelectedTransaction(null);
        setSelectedPostings([]);
        setError(null);
        await Promise.all([refreshEntries(), refreshAccounts(), refreshRefNumbers()]);
      } catch (value: unknown) {
        setError(value instanceof Error ? value.message : "Reversal failed.");
      }
    },
    [refreshAccounts, refreshEntries, refreshRefNumbers, services.transactionService]
  );

  const updateRegisterEntryInline = useCallback(
    async (entryId: string, input: InlineEntryEditorInput) => {
      const payment = Number(input.payment || 0);
      const deposit = Number(input.deposit || 0);
      await services.registerService.updateRegisterEntry(entryId, {
        date: input.date,
        refNumber: input.refNo || undefined,
        payee: input.payee || undefined,
        memo: input.memo || undefined,
        payment: payment > 0 ? payment : undefined,
        deposit: deposit > 0 ? deposit : undefined,
        reconcileStatus: input.reconcileStatus,
        counterpartyAccountId: input.accountTypeId || undefined
      });
      await refreshEntries();
      await refreshAccounts();
    },
    [refreshAccounts, refreshEntries, services.registerService]
  );

  const setEntryReconcileStatus = useCallback(
    async (entryId: string, status: ReconcileStatus) => {
      await services.registerService.setReconcileStatus(entryId, status);
      await refreshEntries();
    },
    [refreshEntries, services.registerService]
  );

  const cycleDraftReconcileStatus = useCallback(() => {
    setDraftTransaction((current) =>
      current ? { ...current, reconcileStatus: nextReconcileStatus(current.reconcileStatus) } : current
    );
  }, []);

  const cycleReconcileStatus = useCallback(
    async (entryId: string) => {
      const entry = entries.find((item) => item.id === entryId);
      const next = nextReconcileStatus(entry?.reconcileStatus ?? "");
      setEntries((previous) =>
        previous.map((item) => (item.id === entryId ? { ...item, reconcileStatus: next } : item))
      );
      try {
        await services.registerService.setReconcileStatus(entryId, next);
      } catch (value: unknown) {
        await refreshEntries();
        setError(value instanceof Error ? value.message : "Failed to update reconcile status.");
      }
    },
    [entries, refreshEntries, services.registerService]
  );

  const deleteRegisterEntryInline = useCallback(
    async (entryId: string) => {
      await services.registerService.deleteRegisterEntry(entryId);
      await refreshEntries();
      await refreshAccounts();
    },
    [refreshAccounts, refreshEntries, services.registerService]
  );

  const batchUpdateRegisterEntries = useCallback(
    async (updates: BatchRegisterEntryUpdate[]) => {
      await services.registerService.batchUpdateRegisterEntries(updates);
      await Promise.all([refreshEntries(), refreshAccounts()]);
    },
    [refreshAccounts, refreshEntries, services.registerService]
  );

  const batchDeleteRegisterEntries = useCallback(
    async (entryIds: string[]) => {
      await services.registerService.batchDeleteRegisterEntries(entryIds);
      await Promise.all([refreshEntries(), refreshAccounts()]);
    },
    [refreshAccounts, refreshEntries, services.registerService]
  );

  return {
    accounts,
    entries,
    availableTransactionTypes,
    generalBalance,
    selectedAccountId,
    selectedAccount,
    selectedTransaction,
    selectedTransactionType,
    selectedPostings,
    draftErrors,
    draftTransaction,
    draftSplits,
    isSplitMode,
    error,
    isSavingDraft,
    setSelectedAccountId,
    addSelectedTransaction,
    cancelDraftTransaction,
    cycleDraftReconcileStatus,
    cycleReconcileStatus,
    setEntryReconcileStatus,
    deleteRegisterEntryInline,
    updateRegisterEntryInline,
    batchUpdateRegisterEntries,
    batchDeleteRegisterEntries,
    selectTransactionType,
    saveDraftTransaction,
    selectTransaction,
    updateDraftField,
    voidTransaction,
    reverseTransaction,
    importTransactions,
    createJournalEntry,
    createAccount,
    toggleSplitMode,
    addDraftSplitLine,
    removeDraftSplitLine,
    updateDraftSplitLine
  };
}
