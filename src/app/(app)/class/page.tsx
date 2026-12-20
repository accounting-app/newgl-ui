import type { Metadata } from "next";
import { TrackingListPage } from "@/components/accounting/tracking-list-page";

export const metadata: Metadata = {
  title: "Classes"
};

// QBO's own address: /app/class.
export default function ClassRoute() {
  return <TrackingListPage kind="class" />;
}
