import type { Metadata } from "next";
import { DocumentsPage } from "@/components/documents/documents-page";

export const metadata: Metadata = { title: "Delayed Credits" };

export default function DelayedCreditsPage() {
  return <DocumentsPage kind="DELAYED_CREDIT" />;
}
