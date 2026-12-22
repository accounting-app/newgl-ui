import type { Metadata } from "next";
import { AdjustmentToolsPage } from "@/components/accounting/adjustment-tools-page";

export const metadata: Metadata = {
  title: "Adjustment tools"
};

export default function AdjustmentsRoute() {
  return <AdjustmentToolsPage />;
}
