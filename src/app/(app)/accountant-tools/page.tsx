import type { Metadata } from "next";
import { AccountantToolsPage } from "@/components/accounting/accountant-tools-page";

export const metadata: Metadata = {
  title: "Accountant tools"
};

export default function AccountantToolsRoute() {
  return <AccountantToolsPage />;
}
