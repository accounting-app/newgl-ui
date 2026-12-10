import type { Metadata } from "next";
import { Suspense } from "react";
import { CreditFormPage } from "@/components/accounting/credit-form-page";

export const metadata: Metadata = {
  title: "Credit Memo"
};

export default function Route() {
  return (
    <Suspense fallback={null}>
      <CreditFormPage kind="creditmemo" />
    </Suspense>
  );
}
