import type { Metadata } from "next";
import { Suspense } from "react";
import { EstimateFormPage } from "@/components/sales/estimate-form-page";

export const metadata: Metadata = {
  title: "Estimate"
};

// QBO's own URL shape: /app/estimate?txnId=<id>. useSearchParams needs a Suspense boundary.
export default function EstimateRoute() {
  return (
    <Suspense fallback={null}>
      <EstimateFormPage />
    </Suspense>
  );
}
