import type { Metadata } from "next";
import { externalServices, OFF_REASON } from "@/lib/external-services";
import { ServiceOffPage } from "@/components/shared/service-off-page";
import { PaymentRequestsPage } from "@/components/sales/payment-requests-page";

export const metadata: Metadata = {
  title: "Payment links"
};

// QBO's own URL shape: /app/paymentrequests
export default function PaymentRequestsRoute() {
  return externalServices.payments ? <PaymentRequestsPage /> : <ServiceOffPage title="Payment links" reason={OFF_REASON.payments} backHref="/all-apps/sales-get-paid" backLabel="Back to Sales & Get Paid" />;
}
