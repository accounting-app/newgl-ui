import type { Metadata } from "next";
import { OptionsPage } from "@/components/settings/options-page";

export const metadata: Metadata = {
  title: "Options"
};

export default function OptionsRoute() {
  return <OptionsPage />;
}
