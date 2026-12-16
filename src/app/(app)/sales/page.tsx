import type { Metadata } from "next";
import { Suspense } from "react";
import { SalesTransactionsPage } from "@/components/sales/sales-transactions-page";

export const metadata: Metadata = {
  title: "Sales transactions"
};

// QBO's own URL shape: /app/sales?saleType=all&status=open&date=d-30
export default function SalesRoute() {
  return (
    <Suspense fallback={null}>
      <SalesTransactionsPage />
    </Suspense>
  );
}
