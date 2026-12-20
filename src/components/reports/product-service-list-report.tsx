"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ListReportPage } from "@/components/reports/list-report-page";
import { useVendors } from "@/lib/hooks/use-vendors";
import { defaultListSettings, type ListColumn } from "@/lib/reports/list-report";
import { listProductsServices, type ProductOrService } from "@/lib/services/products-services-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";

const TYPE_LABEL: Record<string, string> = { SERVICE: "Service", PRODUCT: "Non-Inventory", NON_INVENTORY: "Non-Inventory", INVENTORY: "Inventory" };

/** QuickBooks' "Product/Service List" report (token=ITEM_PRICE): name, type, description and sales price, with more columns to add in Customize. */
export function ProductServiceListReport() {
  const [items, setItems] = useState<ProductOrService[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const { items: vendors } = useVendors();
  const load = useCallback(() => {
    listProductsServices().then(setItems).catch(() => setItems([]));
    getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, []);
  useEffect(load, [load]);

  const columns = useMemo<ListColumn<ProductOrService>[]>(() => {
    const account = (id?: string) => accounts.find((a) => a.id === id)?.name ?? "";
    return [
      { key: "name", label: "Product/Service full name", get: (i) => (i.parentId ? `${items.find((p) => p.id === i.parentId)?.name ?? ""}:${i.name}` : i.name), filter: { kind: "item", options: items.map((i) => i.name).sort((a, b) => a.localeCompare(b)) } },
      { key: "type", label: "Type", get: (i) => TYPE_LABEL[i.type] ?? i.type },
      { key: "description", label: "Memo/Description", get: (i) => i.description ?? "" },
      { key: "salesPrice", label: "Sales price", numeric: true, get: (i) => i.salesPrice ?? "" },
      { key: "category", label: "Category", get: (i) => i.category ?? "" },
      { key: "sku", label: "SKU", get: (i) => i.sku ?? "" },
      { key: "purchasePrice", label: "Purchase price", numeric: true, get: (i) => i.purchaseCost ?? "" },
      { key: "purchaseDescription", label: "Purchase description", get: (i) => i.purchaseDescription ?? "" },
      { key: "incomeAccount", label: "Sales account full name", get: (i) => account(i.incomeAccountId) },
      { key: "expenseAccount", label: "Purchase account full name", get: (i) => account(i.expenseAccountId) },
      { key: "vendor", label: "Preferred vendor name", get: (i) => vendors.find((v) => v.id === i.preferredVendorId)?.name ?? "" },
      { key: "quantity", label: "Quantity on hand", numeric: true, get: (i) => (i.type === "INVENTORY" ? i.quantityOnHand ?? 0 : "") },
      { key: "reorderPoint", label: "Reorder point", numeric: true, get: (i) => i.reorderPoint ?? "" },
      { key: "assetAccount", label: "Inventory asset account", get: (i) => (i.type === "INVENTORY" ? account(i.inventoryAssetAccountId) : "") },
      { key: "className", label: "Class", get: (i) => i.className ?? "", filter: { kind: "item", options: [...new Set(items.map((i) => i.className).filter((c): c is string => Boolean(c)))].sort() } },
      { key: "locationName", label: "Location", get: (i) => i.locationName ?? "" },
      { key: "taxable", label: "Taxable", get: (i) => (i.taxable ? "Yes" : "No") },
      { key: "createdOn", label: "Created on", get: (i) => i.createdAt.slice(0, 10), filter: { kind: "date" } },
      { key: "modifiedOn", label: "Modified on", get: (i) => (i.updatedAt ?? i.createdAt).slice(0, 10), filter: { kind: "date" } },
      { key: "deleted", label: "Deleted", get: (i) => (i.status === "ARCHIVED" ? "Yes" : "No"), filter: { kind: "boolean", options: ["Yes", "No"] } }
    ];
  }, [accounts, vendors, items]);

  // QuickBooks opens this report hiding deleted (inactive) items.
  const defaults = useMemo(() => defaultListSettings(columns, ["name", "type", "description", "salesPrice"], [{ field: "deleted", conditions: [{ op: "not_equals", value: "Yes" }] }]), [columns]);
  return <ListReportPage reportType="product-service-list" title="Product/Service List" columns={columns} rows={items} defaults={defaults} onRefresh={load} />;
}
