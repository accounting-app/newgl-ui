import type { Metadata } from "next";
import { PaymentRequestsPage } from "@/components/sales/payment-requests-page";

export const metadata: Metadata = {
  title: "Payment links"
};

// QBO's own URL shape: /app/paymentrequests
export default function PaymentRequestsRoute() {
  return <PaymentRequestsPage />;
}
