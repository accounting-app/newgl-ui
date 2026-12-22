import type { Metadata } from "next";
import { FindReplacePage } from "@/components/accounting/find-replace-page";

export const metadata: Metadata = {
  title: "Find and replace"
};

export default function FindReplaceRoute() {
  return <FindReplacePage />;
}
