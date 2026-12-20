import type { ProductOrService } from "@/lib/services/products-services-service";

// The file QuickBooks gives for "Export" on Products & services: same 15 columns, text in quotes, numbers bare,
// empty cells empty, lines ending in LF with no final line break.
const HEADERS = ["Product/Service Name", "Quantity on hand", "Item type", "Single,parent or variant?", "Category", "SKU", "Price", "Cost", "Income Account", "Expense Account", "Inventory asset account", "Sales Description", "Purchase Description", "Reorder Point", "Preferred Vendor"];

const text = (value: string | undefined | null) => `"${(value ?? "").replaceAll('"', '""')}"`;
// A leading = + - @ in a text cell can run as a formula when the file is opened in a spreadsheet.
const safeText = (value: string | undefined | null) => text(value && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
const num = (value: number | undefined) => (value == null ? "" : String(value));

/** `all` is every item (a sub-item's parent may not be in the filtered list); sub-items are written "Parent:Child". */
export function itemsToCsv(items: ProductOrService[], accountName: (id?: string) => string, vendorName: (id?: string) => string, all: ProductOrService[] = items): string {
  const parentOf = (i: ProductOrService) => (i.parentId ? all.find((p) => p.id === i.parentId) : undefined);
  const rows = items.map((i) => {
    const parent = parentOf(i);
    const isParent = all.some((c) => c.parentId === i.id);
    return [
      safeText(parent ? `${parent.name}:${i.name}` : i.name), i.type === "INVENTORY" ? num(i.quantityOnHand ?? 0) : "0", text(i.type === "SERVICE" ? "Service" : i.type === "INVENTORY" ? "Inventory" : "Non-inventory"),
      text(parent ? "Variant" : isParent ? "Parent" : "Single"), i.category ? safeText(i.category) : "", i.sku ? safeText(i.sku) : "",
      num(i.salesPrice), num(i.purchaseCost), text(accountName(i.incomeAccountId)), text(accountName(i.expenseAccountId)), text(i.type === "INVENTORY" ? accountName(i.inventoryAssetAccountId) : ""),
      i.description ? safeText(i.description) : text(""), safeText(i.purchaseDescription ?? ""), num(i.reorderPoint), text(vendorName(i.preferredVendorId))
    ].join(",");
  });
  return [HEADERS.map(text).join(","), ...rows].join("\n");
}

/** ProductsServicesList_<Company>_MM_DD_YYYY.csv */
export function itemsExportFileName(company: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const name = company.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "") || "Company";
  return `ProductsServicesList_${name}_${pad(date.getMonth() + 1)}_${pad(date.getDate())}_${date.getFullYear()}.csv`;
}

export function downloadItemsCsv(csv: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
