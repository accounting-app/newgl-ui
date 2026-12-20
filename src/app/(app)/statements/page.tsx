import type { Metadata } from "next";
import { CreateStatementsPage } from "@/components/sales/create-statements-page";

export const metadata: Metadata = {
  title: "Create statements"
};

export default function StatementsRoute() {
  return <CreateStatementsPage />;
}
