import type { Metadata } from "next";
import { externalServices, OFF_REASON } from "@/lib/external-services";
import { ServiceOffPage } from "@/components/shared/service-off-page";
import { PaymentsActivationPage } from "@/components/sales/payments-activation-page";

export const metadata: Metadata = {
  title: "Set up online payments"
};

// QBO's own URL shape: /app/paymentsactivation?p_prioritycode=getpaidonline
export default function PaymentsActivationRoute() {
  return externalServices.payments ? <PaymentsActivationPage /> : <ServiceOffPage title="Set up online payments" reason={OFF_REASON.payments} backHref="/all-apps/sales-get-paid" backLabel="Back to Sales & Get Paid" />;
}
