import type { Metadata } from "next";
import { ManagementReportsPage } from "@/components/reports/management-reports-page";

export const metadata: Metadata = {
  title: "Management reports"
};

export default function ManagementReportsRoute() {
  return <ManagementReportsPage />;
}
