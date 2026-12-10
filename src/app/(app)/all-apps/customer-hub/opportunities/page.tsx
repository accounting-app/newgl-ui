import type { Metadata } from "next";
import { OpportunitiesPage } from "@/components/customer-hub/opportunities-page";

export const metadata: Metadata = {
  title: "Opportunities"
};

export default function OpportunitiesRoute() {
  return <OpportunitiesPage />;
}
