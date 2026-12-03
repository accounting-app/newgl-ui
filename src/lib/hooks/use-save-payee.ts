"use client";

import { useCallback } from "react";
import { saveExtras } from "@/lib/contacts/contact-extras";
import { announceContactsChanged } from "@/lib/hooks/contacts-changed";
import { useCustomers } from "@/lib/hooks/use-customers";
import { useEmployees } from "@/lib/hooks/use-employees";
import { useVendors } from "@/lib/hooks/use-vendors";
import { PAYEE_LIST_LABEL, type PayeeOption } from "@/lib/payees/payee-records";

/**
 * Saves a payee from the "Add new payee" panel to the list that matches its
 * profile type: Customer -> Customers, Vendor -> Vendors, Employee -> Employees.
 * A name that is already in that list isn't added a second time.
 */
export function useSavePayee() {
  const customers = useCustomers();
  const vendors = useVendors();
  const employees = useEmployees();

  const savePayee = useCallback(
    async (payee: PayeeOption): Promise<{ listLabel: string; created: boolean }> => {
      const listLabel = PAYEE_LIST_LABEL[payee.kind];
      const same = (name: string) => name.trim().toLowerCase() === payee.name.trim().toLowerCase();
      const d = payee.details ?? {};

      if (payee.kind === "CUSTOMER") {
        if (customers.items.some((c) => same(c.name))) return { listLabel, created: false };
        const created = await customers.add({ name: payee.name, companyName: d.companyName, email: d.email, phone: d.phone, address: d.address });
        if (d.extras) saveExtras(created.id, d.extras);
        announceContactsChanged();
        return { listLabel, created: true };
      }
      if (payee.kind === "VENDOR") {
        if (vendors.items.some((v) => same(v.name))) return { listLabel, created: false };
        const created = await vendors.add({ name: payee.name, companyName: d.companyName, email: d.email, phone: d.phone, address: d.address, taxId: d.taxId });
        if (d.extras) saveExtras(created.id, d.extras);
        announceContactsChanged();
        return { listLabel, created: true };
      }
      if (employees.items.some((e) => same(e.name))) return { listLabel, created: false };
      await employees.add({ name: payee.name, email: d.email, hireDate: d.hireDate });
      announceContactsChanged();
      return { listLabel, created: true };
    },
    [customers, vendors, employees]
  );

  const hydrated = customers.hydrated && vendors.hydrated && employees.hydrated;
  // If a list failed to load, it looks empty: callers must not treat every name as missing then.
  const loadError = customers.error ?? vendors.error ?? employees.error ?? null;
  return { savePayee, hydrated, loadError, customers: customers.items, vendors: vendors.items, employees: employees.items };
}
