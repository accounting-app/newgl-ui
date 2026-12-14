import type {
  Account,
  AccountHierarchy,
  BankRule,
  CreateAccountInput,
  CreateBankRuleInput,
  CreateExcludedFeedRowInput,
  CreateTransactionInput,
  ExcludedFeedRow,
  ImportTransactionsInput,
  ImportTransactionsResult,
  LedgerPosting,
  ListTransactionsFilter,
  ReconcileStatus,
  RegisterEntry,
  Transaction,
  UpdateAccountInput,
  UpdateBankRuleInput
} from "@/modules/accounting/domain/models";

export type AccountMove = { id: string; name?: string; sortOrder: number };

export interface AccountService {
  createAccount(input: CreateAccountInput): Promise<Account>;
  updateAccount(id: string, input: UpdateAccountInput): Promise<Account>;
  /** Drag and drop in edit mode: new positions (and new names for sub-accounts moved under another parent), all or nothing. */
  reorderAccounts(moves: AccountMove[]): Promise<Account[]>;
  closeAccount(id: string): Promise<void>;
  /** Permanently removes an account with zero posting activity. Rejects if any transaction posts to it -- use closeAccount (Archive) instead for accounts with history. */
  deleteAccount(id: string): Promise<void>;
  getAccountById(id: string): Promise<Account>;
  listAccounts(): Promise<Account[]>;
  getAccountHierarchy(): Promise<AccountHierarchy>;
}

export interface TransactionService {
  createTransaction(input: CreateTransactionInput): Promise<Transaction>;
  getTransactionById(id: string): Promise<Transaction>;
  /** Re-saves a transaction from its full form: header and lines are replaced. */
  updateTransaction(id: string, input: Omit<CreateTransactionInput, "type" | "reconcileStatus">): Promise<Transaction>;
  listTransactions(filter?: ListTransactionsFilter): Promise<Transaction[]>;
  postTransaction(id: string): Promise<Transaction>;
  voidTransaction(id: string): Promise<Transaction>;
  reverseTransaction(id: string): Promise<Transaction>;
  createDeposit(input: Omit<CreateTransactionInput, "type">): Promise<Transaction>;
  createTransfer(input: Omit<CreateTransactionInput, "type">): Promise<Transaction>;
  importTransactions(input: ImportTransactionsInput): Promise<ImportTransactionsResult>;
}

export interface LedgerService {
  getPostingsByTransactionId(transactionId: string): Promise<LedgerPosting[]>;
  listPostings(): Promise<LedgerPosting[]>;
}

export interface RegisterService {
  listRegisterEntries(accountId: string): Promise<RegisterEntry[]>;
  getTransactionDetail(transactionId: string): Promise<{
    transaction: Transaction;
    postings: LedgerPosting[];
    registerEntries: RegisterEntry[];
  }>;
  updateRegisterEntry(
    entryId: string,
    input: Pick<RegisterEntry, "date" | "refNumber" | "payee" | "memo"> & {
      payment?: number;
      deposit?: number;
      reconcileStatus?: ReconcileStatus;
      counterpartyAccountId?: string;
    }
  ): Promise<RegisterEntry>;
  /**
   * Several updates applied as ONE change: all of them or none (and one ledger
   * version, so one undo). Each item is a full single-entry update, minus the
   * amount -- amounts are edited one transaction at a time.
   */
  batchUpdateRegisterEntries(updates: BatchRegisterEntryUpdate[]): Promise<RegisterEntry[]>;
  setReconcileStatus(entryId: string, status: ReconcileStatus): Promise<RegisterEntry>;
  deleteRegisterEntry(entryId: string): Promise<RegisterEntry>;
  /** Deletes several entries' transactions as one change: all or none. */
  batchDeleteRegisterEntries(entryIds: string[]): Promise<RegisterEntry[]>;
}

export type BatchRegisterEntryUpdate = Pick<RegisterEntry, "date" | "refNumber" | "payee" | "memo"> & {
  entryId: string;
  reconcileStatus?: ReconcileStatus;
  counterpartyAccountId?: string;
  className?: string;
  location?: string;
};

export interface BankRuleService {
  listRules(): Promise<BankRule[]>;
  createRule(input: CreateBankRuleInput): Promise<BankRule>;
  updateRule(id: string, input: UpdateBankRuleInput): Promise<BankRule>;
  deleteRule(id: string): Promise<void>;
}

export interface ExcludedFeedRowService {
  listExcludedRows(mainAccountId?: string): Promise<ExcludedFeedRow[]>;
  createExcludedRow(input: CreateExcludedFeedRowInput): Promise<ExcludedFeedRow>;
  deleteExcludedRow(id: string): Promise<void>;
}

export type ServiceContainer = {
  accountService: AccountService;
  transactionService: TransactionService;
  ledgerService: LedgerService;
  registerService: RegisterService;
  bankRuleService: BankRuleService;
  excludedFeedRowService: ExcludedFeedRowService;
};
