"use client";

import { useSearchParams } from "next/navigation";
import { ProductServiceListReport } from "@/components/reports/product-service-list-report";
import { ReportBuilderPage } from "@/components/reports/report-builder-page";

/** QBO's /report/builder picks the report by its token: ITEM_PRICE is the Product/Service List; anything else is the payee Profit and Loss. */
export function ReportBuilderRouter() {
  const token = useSearchParams().get("token");
  return token === "ITEM_PRICE" ? <ProductServiceListReport /> : <ReportBuilderPage />;
}
