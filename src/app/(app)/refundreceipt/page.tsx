import type { Metadata } from "next";
import { Suspense } from "react";
import { SalesReceiptFormPage } from "@/components/accounting/sales-receipt-form-page";

export const metadata: Metadata = {
  title: "Refund Receipt"
};

export default function RefundReceiptRoute() {
  return (
    <Suspense fallback={null}>
      <SalesReceiptFormPage refund />
    </Suspense>
  );
}
