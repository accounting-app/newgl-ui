import type { Metadata } from "next";
import { Suspense } from "react";
import { SalesTransactionsPage } from "@/components/sales/sales-transactions-page";

export const metadata: Metadata = {
  title: "Sales transactions"
};

// The filters live in the address (?saleType=all&status=open&date=d-30); useSearchParams needs a Suspense boundary.
export default function SalesTransactionsRoute() {
  return (
    <Suspense fallback={null}>
      <SalesTransactionsPage />
    </Suspense>
  );
}
