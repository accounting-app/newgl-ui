"use client";

import { announceContactsChanged, CONTACTS_CHANGED_EVENT } from "@/lib/hooks/contacts-changed";
import { useCallback, useEffect, useState } from "react";
import {
  createCustomer,
  deleteCustomer,
  listCustomers,
  mergeCustomers,
  updateCustomer,
  type CreateCustomerInput,
  type Customer,
  type MergeCustomersResult,
  type UpdateCustomerInput
} from "@/lib/services/customers-service";

/**
 * Real, API-backed customer directory -- Phase 1.5, Step 6 (see
 * newgl-specs/plans/qbo-free-features/QBO_FREE_FEATURES_PLAN.md). Same
 * shape/rationale as use-vendors.ts, its AP mirror. Shared by every
 * screen that reads or writes customers (Customers, Sales Transactions,
 * Invoices, Estimates, both overviews) via useSalesData, not read
 * independently per screen.
 */
export function useCustomers() {
  const [items, setItems] = useState<Customer[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const customers = await listCustomers();
      setItems(customers);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load customers");
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Another copy of this list added a record (e.g. a payee saved from a register): reload.
  useEffect(() => {
    window.addEventListener(CONTACTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CONTACTS_CHANGED_EVENT, refresh);
  }, [refresh]);

  const add = useCallback(async (input: CreateCustomerInput): Promise<Customer> => {
    const created = await createCustomer(input);
    setItems((current) => [...current, created]);
    if (input.openingBalance) announceContactsChanged();
    return created;
  }, []);

  const update = useCallback(async (id: string, patch: UpdateCustomerInput): Promise<Customer> => {
    const updated = await updateCustomer(id, patch);
    setItems((current) => current.map((c) => (c.id === id ? updated : c)));
    if (patch.openingBalance !== undefined || patch.openingBalanceDate !== undefined) announceContactsChanged();
    return updated;
  }, []);

  const remove = useCallback(async (id: string): Promise<void> => {
    await deleteCustomer(id);
    setItems((current) => current.filter((c) => c.id !== id));
  }, []);

  /** Merge contacts: everything of `fromId` moves to `intoId`, and `fromId` is deleted. */
  const merge = useCallback(async (fromId: string, intoId: string): Promise<MergeCustomersResult> => {
    const result = await mergeCustomers(fromId, intoId);
    setItems((current) => current.filter((c) => c.id !== fromId));
    announceContactsChanged();
    return result;
  }, []);

  return { items, hydrated, error, add, update, remove, merge, refresh };
}
