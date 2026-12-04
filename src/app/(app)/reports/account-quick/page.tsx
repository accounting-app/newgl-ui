import type { Metadata } from "next";
import { AccountQuickReportPage } from "@/components/reports/account-quick-report-page";

export const metadata: Metadata = {
  title: "Account QuickReport"
};

export default function AccountQuickReportRoute() {
  return <AccountQuickReportPage />;
}
