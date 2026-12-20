import type { Metadata } from "next";
import { TrackingListPage } from "@/components/accounting/tracking-list-page";

export const metadata: Metadata = {
  title: "Locations"
};

// QBO's own address: /app/location.
export default function LocationRoute() {
  return <TrackingListPage kind="location" />;
}
