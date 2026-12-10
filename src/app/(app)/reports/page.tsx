import type { Metadata } from "next";
import { ReportsIndex } from "@/components/reports/reports-index";
import { ReportsShell } from "@/components/reports/reports-shell";

export const metadata: Metadata = {
  title: "Standard Reports"
};

export default function ReportsIndexPage() {
  return (
    <ReportsShell>
      <ReportsIndex />
    </ReportsShell>
  );
}
