import type { Metadata } from "next";

import { BackupPage } from "@/components/accounting/backup-page";

export const metadata: Metadata = {
  title: "Backup"
};

export default function Route() {
  return <BackupPage />;
}
