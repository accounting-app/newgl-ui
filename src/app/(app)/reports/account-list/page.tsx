import type { Metadata } from "next";
import { AccountListReportPage } from "@/components/reports/account-list-report-page";

export const metadata: Metadata = {
  title: "Account List"
};

export default function AccountListPage() {
  return <AccountListReportPage />;
}
