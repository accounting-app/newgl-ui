import type { Metadata } from "next";
import { ReportsIndex } from "@/components/reports/reports-index";

export const metadata: Metadata = {
  title: "Standard Reports"
};

export default function ReportsIndexPage() {
  return <ReportsIndex />;
}
