import type { Metadata } from "next";
import { PrintChecksPage } from "@/components/expenses-bills/print-checks-page";

export const metadata: Metadata = {
  title: "Print checks"
};

export default function PrintChecksRoute() {
  return <PrintChecksPage />;
}
