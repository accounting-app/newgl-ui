import { describe, expect, test } from "bun:test";
import { itemsExportFileName, itemsToCsv } from "./items-export";
import type { ProductOrService } from "@/lib/services/products-services-service";

const item = (over: Partial<ProductOrService>): ProductOrService => ({ id: "1", name: "Tequeno", type: "SERVICE", status: "ACTIVE", createdAt: "", ...over });

describe("itemsToCsv", () => {
  test("matches QuickBooks' export layout", () => {
    const csv = itemsToCsv([item({ sku: "123412", salesPrice: 0.7, description: "comida frita", incomeAccountId: "a1" })], (id) => (id === "a1" ? "Services" : ""), () => "");
    const [header, row] = csv.split("\n");
    expect(header.startsWith('"Product/Service Name","Quantity on hand","Item type","Single,parent or variant?","Category","SKU"')).toBe(true);
    expect(row).toBe('"Tequeno","0","Service","Single",,"123412",0.7,,"Services","","","comida frita","",,""'.replace('"0"', "0"));
    expect(csv.endsWith("\n")).toBe(false);
  });
  test("non-inventory type and quotes in names", () => {
    expect(itemsToCsv([item({ name: 'A "big" one', type: "PRODUCT" })], () => "", () => "")).toContain('"A ""big"" one",0,"Non-inventory"');
  });
  test("inventory items and sub-items", () => {
    const parent = item({ id: "p", name: "Shirt", type: "INVENTORY", quantityOnHand: 12, reorderPoint: 3, inventoryAssetAccountId: "inv" });
    const child = item({ id: "c", name: "Shirt-L", type: "PRODUCT", parentId: "p" });
    const rows = itemsToCsv([parent, child], (id) => (id === "inv" ? "Inventory Asset" : ""), () => "").split("\n");
    expect(rows[1]).toContain('"Shirt",12,"Inventory","Parent"');
    expect(rows[1]).toContain('"Inventory Asset"');
    expect(rows[1]).toContain(",3,");
    expect(rows[2]).toContain('"Shirt:Shirt-L",0,"Non-inventory","Variant"');
  });
});

test("file name", () => {
  expect(itemsExportFileName("David Castillo", new Date(2026, 11, 19))).toBe("ProductsServicesList_David_Castillo_12_19_2026.csv");
});
