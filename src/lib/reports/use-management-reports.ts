"use client";

import { useCompany } from "@/lib/company/company-provider";
import { useCompanyData } from "@/lib/local-store/use-company-data";
import { companyScopedKey } from "@/lib/local-store/use-local-collection";
import type { ManagementReport } from "@/lib/reports/management";

/** The company's management report package, kept on the server. */
export function useManagementReports() {
  const { activeCompany } = useCompany();
  return useCompanyData<ManagementReport[]>(activeCompany ? companyScopedKey(activeCompany.name, "management-reports") : "newgl:phase1:pending:management-reports", []);
}
