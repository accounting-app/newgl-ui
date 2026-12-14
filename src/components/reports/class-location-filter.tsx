"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { useCompany } from "@/lib/company/company-provider";
import { postingsByClassOrLocation, transactionsByClassOrLocation, usedClassesAndLocations, type ClassOrLocation } from "@/lib/reports/class-filter";
import type { LedgerPosting, Transaction } from "@/modules/accounting/domain/models";

/** The Class / Location choice on a report: the choices are the ones used on posted transactions. */
export function useClassLocationFilter() {
  const services = useMemo(() => getServiceContainer(), []);
  const { activeCompany } = useCompany();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    setSelected("");
    setTransactions([]);
    services.transactionService.listTransactions({ status: "POSTED" }).then(setTransactions).catch(() => setTransactions([]));
  }, [services, activeCompany?.name]);

  const used = useMemo(() => usedClassesAndLocations(transactions), [transactions]);
  const filter = useMemo<ClassOrLocation | null>(() => {
    const split = selected.indexOf(":");
    return split < 0 ? null : { by: selected.slice(0, split) as ClassOrLocation["by"], value: selected.slice(split + 1) };
  }, [selected]);

  const postings = useCallback((all: LedgerPosting[]) => (filter ? postingsByClassOrLocation(transactions, filter.by, filter.value) : all), [filter, transactions]);
  const narrow = useCallback((all: Transaction[]) => (filter ? transactionsByClassOrLocation(all, filter.by, filter.value) : all), [filter]);

  return {
    selected,
    setSelected,
    used,
    label: filter ? `${filter.by === "class" ? "Class" : "Location"}: ${filter.value}` : "",
    /** The report's postings, narrowed to the chosen class or location. */
    postings,
    transactions: narrow
  };
}

/** Shows nothing until some transaction has a class or a location. */
export function ClassLocationSelect({ filter }: { filter: ReturnType<typeof useClassLocationFilter> }) {
  const { classes, locations } = filter.used;
  if (classes.length === 0 && locations.length === 0) return null;
  return (
    <label className="flex flex-col gap-1 text-xs text-[var(--color-icon-secondary)] print:hidden">
      Class or location
      <select
        value={filter.selected}
        onChange={(event) => filter.setSelected(event.target.value)}
        className="h-9 min-w-[11rem] rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-2 text-sm text-[var(--color-text-primary)]"
      >
        <option value="">All</option>
        {classes.length > 0 ? (
          <optgroup label="Class">
            {classes.map((name) => <option key={name} value={`class:${name}`}>{name}</option>)}
          </optgroup>
        ) : null}
        {locations.length > 0 ? (
          <optgroup label="Location">
            {locations.map((name) => <option key={name} value={`location:${name}`}>{name}</option>)}
          </optgroup>
        ) : null}
      </select>
    </label>
  );
}
