import type { Metadata } from "next";
import { Suspense } from "react";
import { SplitReportsPage } from "@/components/reports/split-reports-page";

export const metadata: Metadata = {
  title: "Reports side by side"
};

export default function Route() {
  return <Suspense fallback={null}><SplitReportsPage /></Suspense>;
}
