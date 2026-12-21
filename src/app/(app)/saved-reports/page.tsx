import type { Metadata } from "next";
import { ManageSavedReportsPage } from "@/components/reports/manage-saved-reports-page";

export const metadata: Metadata = {
  title: "Saved reports"
};

export default function SavedReportsRoute() {
  return <ManageSavedReportsPage />;
}
