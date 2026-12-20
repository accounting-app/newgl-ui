import type { Metadata } from "next";
import { Suspense } from "react";
import { TransactionSearchPage } from "@/components/accounting/transaction-search-page";

export const metadata: Metadata = {
  title: "Advanced transactions search"
};

// QBO's own URL shape: /app/fullSearch/txnSearch?TRANSACTION_TYPE=27&START_DATE=11-16-2026&END_DATE=12-16-2026
export default function TransactionSearchRoute() {
  return (
    <Suspense fallback={null}>
      <TransactionSearchPage />
    </Suspense>
  );
}
