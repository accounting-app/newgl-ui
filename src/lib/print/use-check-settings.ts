"use client";

import { useCompanyData } from "@/lib/local-store/use-company-data";
import { checkSettingsKey, DEFAULT_CHECK_SETTINGS, sanitizeCheckSettings, type CheckPrintSettings } from "@/lib/print/check-settings";

/** The company's check type and alignment, kept on the server so they follow it to any computer. */
export function useCheckSettings(companyName: string | undefined) {
  const key = companyName ? checkSettingsKey(companyName) : "newgl:phase1:pending:check-print-settings";
  const [stored, setStored, hydrated] = useCompanyData<CheckPrintSettings>(key, DEFAULT_CHECK_SETTINGS);
  return [sanitizeCheckSettings(stored), (next: CheckPrintSettings) => setStored(sanitizeCheckSettings(next)), hydrated] as const;
}
