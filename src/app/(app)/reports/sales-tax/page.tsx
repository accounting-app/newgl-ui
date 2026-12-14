import type { Metadata } from "next";
import { SalesTaxReportPage } from "@/components/reports/sales-tax-report-page";

export const metadata: Metadata = {
  title: "Sales Tax Report"
};

export default function SalesTaxReportRoute() {
  return <SalesTaxReportPage />;
}
