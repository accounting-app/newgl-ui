import type { Metadata } from "next";

import { CoiPage } from "@/components/accounting/coi-page";

export const metadata: Metadata = {
  title: "Vendor certificates"
};

export default function Route() {
  return <CoiPage />;
}
