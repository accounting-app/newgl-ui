import type { Metadata } from "next";
import { Suspense } from "react";
import { CreditFormPage } from "@/components/accounting/credit-form-page";

export const metadata: Metadata = {
  title: "Vendor Credit"
};

export default function Route() {
  return (
    <Suspense fallback={null}>
      <CreditFormPage kind="vendorcredit" />
    </Suspense>
  );
}
