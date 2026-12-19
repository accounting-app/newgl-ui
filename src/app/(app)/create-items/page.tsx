import type { Metadata } from "next";
import { BatchImportItemsPage } from "@/components/sales/batch-import-items-page";

export const metadata: Metadata = {
  title: "Batch import products & services"
};

export default function CreateItemsRoute() {
  return <BatchImportItemsPage />;
}
