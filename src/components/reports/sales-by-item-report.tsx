"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { ListReportPage } from "@/components/reports/list-report-page";
import { useSalesData } from "@/components/sales/use-sales-data";
import { defaultListSettings, type ListColumn } from "@/lib/reports/list-report";

type Line = { date: string; type: string; num: string; customer: string; item: string; memo: string; qty: number | ""; rate: number | ""; amount: number };

/**
 * QuickBooks' "Sales by Product/Service Detail": one row for every invoice line that names an item, with the item's
 * name, quantity, rate and amount. Opened from an item's "Run report" (?item=<id>) it is filtered to that item.
 */
export function SalesByItemReport() {
  const itemId = useSearchParams().get("item");
  const { invoices, customers, productsServices, refreshInvoices } = useSalesData();

  const rows = useMemo<Line[]>(() => {
    const name = (id?: string) => {
      const item = productsServices.find((p) => p.id === id);
      const parent = item?.parentId ? productsServices.find((p) => p.id === item.parentId) : undefined;
      return item ? (parent ? `${parent.name}:${item.name}` : item.name) : "";
    };
    return invoices.filter((invoice) => invoice.status !== "VOID").flatMap((invoice) =>
      (invoice.lines ?? []).filter((line) => line.productServiceId).map((line) => ({
        date: invoice.invoiceDate,
        type: "Invoice",
        num: invoice.invoiceNumber ?? "",
        customer: customers.find((c) => c.id === invoice.customerId)?.name ?? "",
        item: name(line.productServiceId),
        memo: line.description ?? "",
        qty: line.qty ?? "",
        rate: line.rate ?? "",
        amount: line.amount
      }))
    );
  }, [invoices, customers, productsServices]);

  const columns = useMemo<ListColumn<Line>[]>(() => [
    { key: "date", label: "Date", get: (r) => r.date, filter: { kind: "date" } },
    { key: "type", label: "Transaction type", get: (r) => r.type },
    { key: "num", label: "Num", get: (r) => r.num },
    { key: "customer", label: "Customer", get: (r) => r.customer },
    { key: "item", label: "Product/Service full name", get: (r) => r.item, filter: { kind: "item", options: [...new Set(productsServices.map((p) => p.name))].sort((a, b) => a.localeCompare(b)) } },
    { key: "memo", label: "Memo/Description", get: (r) => r.memo },
    { key: "qty", label: "Quantity", numeric: true, get: (r) => r.qty },
    { key: "rate", label: "Rate", numeric: true, get: (r) => r.rate },
    { key: "amount", label: "Amount", numeric: true, get: (r) => r.amount }
  ], [productsServices]);

  const defaults = useMemo(() => {
    const picked = itemId ? productsServices.find((p) => p.id === itemId) : undefined;
    const parent = picked?.parentId ? productsServices.find((p) => p.id === picked.parentId) : undefined;
    const filters = picked ? [{ field: "item", conditions: [{ op: "equals_sub", value: parent ? `${parent.name}:${picked.name}` : picked.name }] }] : [];
    return defaultListSettings(columns, ["date", "type", "num", "customer", "item", "memo", "qty", "rate", "amount"], filters);
  }, [columns, itemId, productsServices]);

  return <ListReportPage reportType={`sales-by-item-${itemId ?? "all"}`} title="Sales by Product/Service Detail" columns={columns} rows={rows} defaults={defaults} onRefresh={() => void refreshInvoices()} />;
}
