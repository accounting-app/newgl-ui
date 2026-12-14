import type { Metadata } from "next";
import { DocumentsPage } from "@/components/documents/documents-page";

export const metadata: Metadata = { title: "Sales Orders" };

export default function SalesOrdersPage() {
  return <DocumentsPage kind="SALES_ORDER" />;
}
