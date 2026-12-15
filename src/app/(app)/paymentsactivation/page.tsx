import type { Metadata } from "next";
import { PaymentsActivationPage } from "@/components/sales/payments-activation-page";

export const metadata: Metadata = {
  title: "Set up online payments"
};

// QBO's own URL shape: /app/paymentsactivation?p_prioritycode=getpaidonline
export default function PaymentsActivationRoute() {
  return <PaymentsActivationPage />;
}
