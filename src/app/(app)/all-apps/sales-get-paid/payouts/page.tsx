import type { Metadata } from "next";
import { externalServices, OFF_REASON } from "@/lib/external-services";
import { ServiceOffPage } from "@/components/shared/service-off-page";
import { PayoutsPage } from "@/components/sales/payouts-page";

export const metadata: Metadata = {
  title: "Payouts"
};

export default function PayoutsRoute() {
  return externalServices.payments ? <PayoutsPage /> : <ServiceOffPage title="Payouts" reason={OFF_REASON.payments} backHref="/all-apps/sales-get-paid" backLabel="Back to Sales & Get Paid" />;
}
