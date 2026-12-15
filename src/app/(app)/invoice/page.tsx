import type { Metadata } from "next";
import { Suspense } from "react";
import { InvoiceFormPage } from "@/components/sales/invoice-form-page";

export const metadata: Metadata = {
  title: "Invoice"
};

// QBO's own URL shape: /app/invoice?txnId=<id>. useSearchParams needs a Suspense boundary.
export default function InvoiceRoute() {
  return (
    <Suspense fallback={null}>
      <InvoiceFormPage />
    </Suspense>
  );
}
