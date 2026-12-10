"use client";

import { useCompany } from "@/lib/company/company-provider";

/** The company's display name (the one in the company picker), for report headings and printouts. */
export function useCompanyName(): string {
  const { activeCompany } = useCompany();
  return activeCompany ? activeCompany.label || activeCompany.name : "";
}
