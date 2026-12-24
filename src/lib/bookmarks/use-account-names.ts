"use client";

import { useEffect, useState } from "react";

import type { NameOf } from "@/lib/bookmarks/describe";
import { getServiceContainer } from "@/lib/services/service-container-v2";

/** Account names for the ids in bookmark addresses; loaded only when one of them has an id. */
export function useAccountNames(paths: string[]): NameOf {
  const needed = paths.some((path) => /=[0-9a-f]{8}-/i.test(path));
  const [names, setNames] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!needed) return;
    getServiceContainer()
      .accountService.listAccounts()
      .then((accounts) => setNames(new Map(accounts.map((account) => [account.id, account.name]))))
      .catch(() => undefined);
  }, [needed]);
  return (id) => names.get(id);
}
