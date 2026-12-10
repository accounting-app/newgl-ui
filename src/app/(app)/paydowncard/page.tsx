import type { Metadata } from "next";
import { Suspense } from "react";
import { CreditFormPage } from "@/components/accounting/credit-form-page";

export const metadata: Metadata = {
  title: "Pay Down Credit Card"
};

export default function Route() {
  return (
    <Suspense fallback={null}>
      <CreditFormPage kind="paydown" />
    </Suspense>
  );
}
