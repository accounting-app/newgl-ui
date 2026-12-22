"use client";

import { externalServices, OFF_REASON } from "@/lib/external-services";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { SelectFieldOption } from "@/components/bank-register/select-field";
import { CsvDropZone } from "@/components/csv-import/csv-drop-zone";
import { CsvImportSummary } from "@/components/csv-import/csv-import-summary";
import { CsvMappingStep } from "@/components/csv-import/csv-mapping-step";
import { CsvReviewTable, isRowSubmittable } from "@/components/csv-import/csv-review-table";
import { ImportConfirmDialog } from "@/components/csv-import/import-confirm-dialog";
import { ImportWizardSteps } from "@/components/csv-import/import-wizard-steps";
import type { WizardStepInfo } from "@/components/csv-import/import-wizard-steps";
import { SelectAccountStep } from "@/components/csv-import/select-account-step";
import { useBodyScrollLock } from "@/hooks/use-body-scroll-lock";
import { useTenant } from "@/lib/tenant/tenant-provider";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { findMatchingRule } from "@/lib/accounting/bank-rules";
import { findDuplicateTransaction, findExclusionMatch } from "@/lib/accounting/feed-dedup";
import { buildReviewRows, detectDateFormat, getColumnLabels, tokenizeCsvText } from "@/modules/accounting/domain/parse-csv";
import { learnPayeeRules, suggestCategorization, suggestColumnMapping } from "@/lib/services/ai-service";
import {
  clearCsvImportSession,
  loadCsvImportSession,
  saveCsvImportSession
} from "@/modules/accounting/domain/csv-import-session";
import {
  DEFAULT_FORMAT_OPTIONS,
  EMPTY_COLUMN_MAPPING,
  type ColumnMapping,
  type FormatOptions,
  type ReviewRow,
  type SignConvention,
  type WizardStep
} from "@/modules/accounting/domain/csv-import";
import type {
  BankRule,
  ExcludedFeedRow,
  ImportTransactionsInput,
  ImportTransactionsResult,
  Transaction
} from "@/modules/accounting/domain/models";

type ImportModalProps = {
  open: boolean;
  onClose: () => void;
  defaultMainAccountId: string;
  accountOptions: SelectFieldOption[];
  onImportTransactions: (input: ImportTransactionsInput) => Promise<ImportTransactionsResult>;
  onSessionChange?: (rowCount: number) => void;
};

const WIZARD_STEPS: WizardStepInfo[] = [
  { key: "UPLOAD" },
  { key: "ACCOUNT" },
  { key: "MAPPING" },
  { key: "VERIFY" }
];

export function ImportModal({
  open,
  onClose,
  defaultMainAccountId,
  accountOptions,
  onImportTransactions,
  onSessionChange
}: ImportModalProps) {
  const { tenant } = useTenant();
  const aiEnabled = externalServices.ai && (tenant?.aiEnabled ?? true);
  const [step, setStep] = useState<WizardStep>("UPLOAD");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mainAccountId, setMainAccountId] = useState(defaultMainAccountId);
  const [formatOptions, setFormatOptions] = useState<FormatOptions>(DEFAULT_FORMAT_OPTIONS);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_COLUMN_MAPPING);
  const [signConvention, setSignConvention] = useState<SignConvention>("ORIGINAL");
  const [isSuggestingMapping, setIsSuggestingMapping] = useState(false);
  const [suggestMappingError, setSuggestMappingError] = useState<string | null>(null);
  const [isSuggestingCategories, setIsSuggestingCategories] = useState(false);
  const [suggestCategoriesError, setSuggestCategoriesError] = useState<string | null>(null);

  const [reviewRows, setReviewRows] = useState<ReviewRow[]>([]);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [resumedFromSession, setResumedFromSession] = useState(false);
  const [bankRules, setBankRules] = useState<BankRule[]>([]);
  const [existingTransactions, setExistingTransactions] = useState<Transaction[]>([]);
  const [excludedFeedRows, setExcludedFeedRows] = useState<ExcludedFeedRow[]>([]);

  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [importResult, setImportResult] = useState<ImportTransactionsResult | null>(null);
  const [submittedRows, setSubmittedRows] = useState<ReviewRow[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    // Deterministic and free (no AI call), so loaded once whenever the
    // wizard opens and applied automatically -- see handleMappingContinue.
    getServiceContainer()
      .bankRuleService.listRules()
      .then(setBankRules)
      .catch(() => setBankRules([]));
  }, [open]);

  const bankRuleMatches = useMemo(() => {
    const matches = new Map<string, BankRule>();
    reviewRows.forEach((row) => {
      const match = findMatchingRule(bankRules, { payee: row.payee, memo: row.memo, rawMemo: row.rawDescription, amount: row.amount }, mainAccountId);
      if (match) matches.set(row.clientRowId, match);
    });
    return matches;
  }, [reviewRows, bankRules]);

  useEffect(() => {
    if (!open || !mainAccountId) return;
    // Powers both duplicate-import detection (date+payee+amount against
    // existing POSTED transactions, computed on the fly, no persistence) and
    // exclude-memory (payee+amount against the user's persisted exclusion
    // list) -- see PLAINGL_FEATURES_TO_IMPLEMENT.md #11.
    getServiceContainer()
      .transactionService.listTransactions({ sourceAccountId: mainAccountId, status: "POSTED" })
      .then(setExistingTransactions)
      .catch(() => setExistingTransactions([]));
    getServiceContainer()
      .excludedFeedRowService.listExcludedRows(mainAccountId)
      .then(setExcludedFeedRows)
      .catch(() => setExcludedFeedRows([]));
  }, [open, mainAccountId]);

  const duplicateMatches = useMemo(() => {
    const matches = new Map<string, Transaction>();
    reviewRows.forEach((row) => {
      const match = findDuplicateTransaction(existingTransactions, mainAccountId, row);
      if (match) matches.set(row.clientRowId, match);
    });
    return matches;
  }, [reviewRows, existingTransactions, mainAccountId]);

  const exclusionMatches = useMemo(() => {
    const matches = new Map<string, ExcludedFeedRow>();
    reviewRows.forEach((row) => {
      const match = findExclusionMatch(excludedFeedRows, mainAccountId, row);
      if (match) matches.set(row.clientRowId, match);
    });
    return matches;
  }, [reviewRows, excludedFeedRows, mainAccountId]);

  useEffect(() => {
    if (!open) return;
    setUploadError(null);
    if (reviewRows.length > 0) {
      // Already have an in-progress review in memory (modal reopened without a reload) — resume as-is.
      setStep("VERIFY");
      return;
    }
    const saved = loadCsvImportSession(defaultMainAccountId);
    if (saved) {
      setReviewRows(saved.rows);
      setSelectedRowIds(new Set(saved.selectedRowClientIds));
      setMainAccountId(saved.mainAccountId);
      setResumedFromSession(true);
      setStep("VERIFY");
    } else {
      setFile(null);
      setRawRows([]);
      setMainAccountId(defaultMainAccountId);
      setFormatOptions(DEFAULT_FORMAT_OPTIONS);
      setMapping(EMPTY_COLUMN_MAPPING);
      setSignConvention("ORIGINAL");
      setSuggestMappingError(null);
      setSuggestCategoriesError(null);
      setResumedFromSession(false);
      setStep("UPLOAD");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (reviewRows.length === 0) return;
    saveCsvImportSession(defaultMainAccountId, {
      mainAccountId,
      rows: reviewRows,
      selectedRowClientIds: [...selectedRowIds]
    });
    onSessionChange?.(reviewRows.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewRows, mainAccountId, selectedRowIds]);

  if (!open) return null;

  function handleFileSelected(selectedFile: File) {
    setUploadError(null);
    selectedFile
      .text()
      .then((text) => {
        const tokenized = tokenizeCsvText(text);
        if (tokenized.length === 0) {
          setUploadError("The file is empty.");
          return;
        }
        setFile(selectedFile);
        setRawRows(tokenized);
        setStep("ACCOUNT");
      })
      .catch(() => setUploadError("Could not read that file. Please try again."));
  }

  async function handleSuggestMapping() {
    setIsSuggestingMapping(true);
    setSuggestMappingError(null);
    try {
      const { mapping: suggested, format } = await suggestColumnMapping(rawRows);

      const hasHeaderRow = format.hasHeaderRow ?? formatOptions.hasHeaderRow;
      const amountColumnsMode = format.amountColumnsMode ?? formatOptions.amountColumnsMode;
      const dataRows = hasHeaderRow ? rawRows.slice(1) : rawRows;
      // The AI only saw 3 rows; check its date format against every row.
      const dateColumn = suggested.dateColumn ?? null;
      const dateFormat =
        (dateColumn !== null
          ? detectDateFormat(dataRows.map((row) => row[dateColumn] ?? ""), format.dateFormat ?? formatOptions.dateFormat)
          : format.dateFormat) ?? formatOptions.dateFormat;

      setFormatOptions((current) => ({ ...current, hasHeaderRow, amountColumnsMode, dateFormat }));
      setMapping({
        ...EMPTY_COLUMN_MAPPING,
        ...suggested,
        // Only one amount layout applies at a time; clear the other so the
        // continue button doesn't validate against a stale column.
        amountColumn: amountColumnsMode === "SINGLE" ? (suggested.amountColumn ?? null) : null,
        debitColumn: amountColumnsMode === "DEBIT_CREDIT" ? (suggested.debitColumn ?? null) : null,
        creditColumn: amountColumnsMode === "DEBIT_CREDIT" ? (suggested.creditColumn ?? null) : null
      });
    } catch (err) {
      setSuggestMappingError(err instanceof Error ? err.message : "Could not suggest a mapping right now.");
    } finally {
      setIsSuggestingMapping(false);
    }
  }

  function handleMappingContinue() {
    const dataRows = formatOptions.hasHeaderRow ? rawRows.slice(1) : rawRows;
    const built = buildReviewRows(dataRows, mapping, formatOptions, signConvention);
    // Deterministic bank rules apply immediately, before any AI call --
    // they're free and instant. Only fills rows with no category yet, so
    // this never overwrites anything (nothing has been set yet here, but
    // keeping the guard makes the intent explicit).
    const withRuleMatches = built.map((row) => {
      if (row.categoryAccountId !== null) return row;
      const match = findMatchingRule(bankRules, { payee: row.payee, memo: row.memo, rawMemo: row.rawDescription, amount: row.amount }, mainAccountId);
      if (!match) return row;
      return { ...row, categoryAccountId: match.targetAccountId, categoryConfidence: null, categorySource: "bank-rule" as const };
    });
    setReviewRows(withRuleMatches);
    setSelectedRowIds(
      new Set(
        withRuleMatches
          .filter((row) => row.parseErrors.length === 0)
          .filter((row) => !findDuplicateTransaction(existingTransactions, mainAccountId, row))
          .filter((row) => !findExclusionMatch(excludedFeedRows, mainAccountId, row))
          .map((row) => row.clientRowId)
      )
    );
    setResumedFromSession(false);
    setStep("VERIFY");
  }

  async function handleSuggestCategories() {
    // categorize needs a non-empty payee (backend schema requires it) --
    // rows without one are left for manual selection.
    const eligibleRows = reviewRows.filter((row) => row.payee.trim() !== "" && row.amount !== null);
    if (eligibleRows.length === 0) return;

    setIsSuggestingCategories(true);
    setSuggestCategoriesError(null);
    try {
      const suggestions = await suggestCategorization(
        eligibleRows.map((row) => ({ payee: row.payee, memo: row.memo || undefined, amount: row.amount! }))
      );
      const suggestionByRowId = new Map(eligibleRows.map((row, index) => [row.clientRowId, suggestions[index]]));
      setReviewRows((current) =>
        current.map((row) => {
          const suggestion = suggestionByRowId.get(row.clientRowId);
          if (!suggestion || suggestion.accountId === null) return row;
          return {
            ...row,
            categoryAccountId: suggestion.accountId,
            categoryConfidence: suggestion.confidence,
            categorySource: suggestion.resolvedBy
          };
        })
      );
    } catch (err) {
      setSuggestCategoriesError(err instanceof Error ? err.message : "Could not suggest categories right now.");
    } finally {
      setIsSuggestingCategories(false);
    }
  }

  async function handleExcludeRow(row: ReviewRow) {
    if (!mainAccountId || row.amount === null || row.payee.trim() === "") return;
    try {
      const created = await getServiceContainer().excludedFeedRowService.createExcludedRow({
        mainAccountId,
        payee: row.payee,
        amount: row.amount
      });
      setExcludedFeedRows((current) => [...current, created]);
      setSelectedRowIds((current) => {
        const next = new Set(current);
        next.delete(row.clientRowId);
        return next;
      });
    } catch {
      // Best-effort -- if this fails the row is simply left as-is.
    }
  }

  function handleSignConventionChange(next: SignConvention) {
    setSignConvention(next);
    setReviewRows((current) => current.map((row) => (row.amount === null ? row : { ...row, amount: -row.amount })));
  }

  function handleRowChange(clientRowId: string, patch: Partial<ReviewRow>) {
    setReviewRows((current) =>
      current.map((row) => (row.clientRowId === clientRowId ? { ...row, ...patch } : row))
    );
  }

  function handleRowDelete(clientRowId: string) {
    setReviewRows((current) => {
      const next = current.filter((row) => row.clientRowId !== clientRowId);
      if (next.length === 0) {
        clearCsvImportSession(defaultMainAccountId);
        onSessionChange?.(0);
      }
      return next;
    });
    setSelectedRowIds((current) => {
      const next = new Set(current);
      next.delete(clientRowId);
      return next;
    });
  }

  function handleStartOver() {
    setReviewRows([]);
    setSelectedRowIds(new Set());
    clearCsvImportSession(defaultMainAccountId);
    onSessionChange?.(0);
    setFile(null);
    setRawRows([]);
    setMainAccountId(defaultMainAccountId);
    setFormatOptions(DEFAULT_FORMAT_OPTIONS);
    setMapping(EMPTY_COLUMN_MAPPING);
    setSignConvention("ORIGINAL");
    setSuggestMappingError(null);
    setSuggestCategoriesError(null);
    setResumedFromSession(false);
    setStep("UPLOAD");
  }

  async function handleConfirmedSubmit(rowsOverride?: ReviewRow[]) {
    const submittable =
      rowsOverride ??
      reviewRows.filter((row) => selectedRowIds.has(row.clientRowId) && isRowSubmittable(row, mainAccountId));
    if (submittable.length === 0 || !mainAccountId) return;

    setIsSubmitting(true);
    try {
      const result = await onImportTransactions({
        mainAccountId,
        rows: submittable.map((row) => ({
          clientRowId: row.clientRowId,
          transactionDate: row.transactionDate!,
          payee: row.payee || undefined,
          memo: row.memo || undefined,
          amount: row.amount!,
          ...(row.categorySplits
            ? { categorySplits: row.categorySplits.map((line) => ({ accountId: line.accountId, amount: Math.abs(Number(line.amount) || 0) })) }
            : { categoryAccountId: row.categoryAccountId! })
        }))
      });
      setImportResult(result);
      setSubmittedRows(submittable);
      setSkippedCount(reviewRows.length - submittable.length);

      // Best-effort -- teaching the payee->account mapping is a nice-to-have
      // that makes future imports cheaper, never something the import result
      // should wait on or fail over. Split rows have no single account to
      // learn, so they're excluded rather than teaching a misleading 1:1
      // payee->account mapping.
      const learnableRows = submittable.filter((row) => row.payee.trim() !== "" && !row.categorySplits);
      if (aiEnabled && learnableRows.length > 0) {
        learnPayeeRules(
          learnableRows.map((row) => ({ payee: row.payee, accountId: row.categoryAccountId! }))
        ).catch(() => {});
      }
      setReviewRows([]);
      setSelectedRowIds(new Set());
      clearCsvImportSession(defaultMainAccountId);
      onSessionChange?.(0);
      setIsConfirmDialogOpen(false);
      setStep("RESULT");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Import failed. Please try again.");
      setIsConfirmDialogOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleClose() {
    // Intentionally does NOT clear reviewRows or the saved session — closing the modal
    // (or reloading the page) must not lose an in-progress review.
    setImportResult(null);
    onClose();
  }

  const selectedSubmittableCount = reviewRows.filter(
    (row) => selectedRowIds.has(row.clientRowId) && isRowSubmittable(row, mainAccountId)
  ).length;

  const autoPostRows = reviewRows.filter(
    (row) =>
      selectedRowIds.has(row.clientRowId) &&
      isRowSubmittable(row, mainAccountId) &&
      bankRuleMatches.get(row.clientRowId)?.autoPost === true
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--color-container-background-primary)]">
      <div className="flex items-center justify-between border-b border-[var(--color-divider-tertiary)] px-6 py-4">
        <p className="text-sm font-medium text-[var(--color-text-primary)]">Import bank transactions</p>
        <button
          type="button"
          aria-label="Close import"
          className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-primary)]"
          onClick={handleClose}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-1 items-start gap-10 overflow-auto px-6 py-10">
        {step !== "RESULT" ? <ImportWizardSteps steps={WIZARD_STEPS} currentStep={step} /> : null}

        <div className="w-full min-w-0 flex-1">
          {step === "UPLOAD" ? <CsvDropZone onFileSelected={handleFileSelected} error={uploadError} /> : null}

          {step === "ACCOUNT" && file ? (
            <SelectAccountStep
              fileName={file.name}
              accountOptions={accountOptions}
              mainAccountId={mainAccountId}
              onMainAccountChange={setMainAccountId}
              onBack={() => setStep("UPLOAD")}
              onContinue={() => setStep("MAPPING")}
            />
          ) : null}

          {step === "MAPPING" && file ? (
            <CsvMappingStep
              fileName={file.name}
              columnLabels={getColumnLabels(rawRows, formatOptions.hasHeaderRow)}
              formatOptions={formatOptions}
              onFormatOptionsChange={(patch) => setFormatOptions((current) => ({ ...current, ...patch }))}
              mapping={mapping}
              onMappingChange={(patch) => setMapping((current) => ({ ...current, ...patch }))}
              onBack={() => setStep("ACCOUNT")}
              onContinue={handleMappingContinue}
              onSuggestMapping={handleSuggestMapping}
              isSuggestingMapping={isSuggestingMapping}
              suggestMappingError={suggestMappingError}
              aiEnabled={aiEnabled}
            />
          ) : null}

          {step === "VERIFY" ? (
            <>
              <CsvReviewTable
                rows={reviewRows}
                accountOptions={accountOptions}
                mainAccountId={mainAccountId}
                selectedRowIds={selectedRowIds}
                onSelectedRowIdsChange={setSelectedRowIds}
                signConvention={signConvention}
                onSignConventionChange={handleSignConventionChange}
                onRowChange={handleRowChange}
                onRowDelete={handleRowDelete}
                onBack={() => setStep("MAPPING")}
                onContinue={() => setIsConfirmDialogOpen(true)}
                isSubmitting={isSubmitting}
                submitError={uploadError}
                backDisabled={resumedFromSession}
                onSuggestCategories={handleSuggestCategories}
                isSuggestingCategories={isSuggestingCategories}
                suggestCategoriesError={suggestCategoriesError}
                aiEnabled={aiEnabled}
                bankRuleMatches={bankRuleMatches}
                duplicateMatches={duplicateMatches}
                exclusionMatches={exclusionMatches}
                onExcludeRow={handleExcludeRow}
                autoPostCount={autoPostRows.length}
                onAutoPost={() => handleConfirmedSubmit(autoPostRows)}
              />
              {resumedFromSession ? (
                <button
                  type="button"
                  className="mt-3 text-xs text-[var(--color-link-text)] hover:underline"
                  onClick={handleStartOver}
                >
                  Start a new import instead
                </button>
              ) : null}
            </>
          ) : null}

          {step === "RESULT" && importResult ? (
            <CsvImportSummary
              result={importResult}
              rows={submittedRows}
              skippedCount={skippedCount}
              onClose={handleClose}
            />
          ) : null}
        </div>
      </div>

      <ImportConfirmDialog
        open={isConfirmDialogOpen}
        transactionCount={selectedSubmittableCount}
        isSubmitting={isSubmitting}
        onCancel={() => setIsConfirmDialogOpen(false)}
        onConfirm={() => handleConfirmedSubmit()}
      />
    </div>
  );
}
