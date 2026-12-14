import type { Metadata } from "next";
import { DocumentsPage } from "@/components/documents/documents-page";

export const metadata: Metadata = { title: "Delayed Charges" };

export default function DelayedChargesPage() {
  return <DocumentsPage kind="DELAYED_CHARGE" />;
}
