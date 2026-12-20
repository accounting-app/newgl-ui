import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Products & Services catalog for the caller's CURRENTLY ACTIVE company
// (see newgl-api's products-services.ts). Phase 1.5, Step 6.
/** PRODUCT is a non-inventory item; INVENTORY items have a counted stock. */
export type ProductServiceType = "SERVICE" | "PRODUCT" | "INVENTORY";

export type ProductOrService = {
  id: string;
  name: string;
  type: ProductServiceType;
  description?: string;
  salesPrice?: number;
  incomeAccountId?: string;
  /** Sales tax applies to this item. */
  taxable?: boolean;
  sku?: string;
  category?: string;
  purchaseDescription?: string;
  purchaseCost?: number;
  expenseAccountId?: string;
  preferredVendorId?: string;
  /** Inventory items: on hand now (the count, less what invoices sold). */
  quantityOnHand?: number;
  reorderPoint?: number;
  inventoryAssetAccountId?: string;
  stockAsOf?: string;
  /** The item this one is a sub-item of. */
  parentId?: string;
  className?: string;
  locationName?: string;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt?: string;
};

export type CreateProductInput = {
  name: string;
  type: ProductServiceType;
  description?: string;
  salesPrice?: number;
  incomeAccountId?: string;
  /** Sales tax applies to this item. */
  taxable?: boolean;
  sku?: string;
  category?: string;
  purchaseDescription?: string;
  purchaseCost?: number;
  expenseAccountId?: string;
  preferredVendorId?: string;
  /** Inventory items: the count when stock tracking starts. */
  quantityOnHand?: number;
  reorderPoint?: number;
  inventoryAssetAccountId?: string;
  stockAsOf?: string;
  parentId?: string;
  className?: string;
  locationName?: string;
};

/** A field set to null is cleared. */
export type UpdateProductInput = Partial<Pick<CreateProductInput, "name" | "type" | "incomeAccountId" | "taxable">> & {
  status?: "ACTIVE" | "ARCHIVED";
  description?: string | null;
  salesPrice?: number | null;
  sku?: string | null;
  category?: string | null;
  purchaseDescription?: string | null;
  purchaseCost?: number | null;
  expenseAccountId?: string | null;
  preferredVendorId?: string | null;
  reorderPoint?: number | null;
  inventoryAssetAccountId?: string | null;
  parentId?: string | null;
  className?: string | null;
  locationName?: string | null;
};

export function listProductsServices(): Promise<ProductOrService[]> {
  return request<ProductOrService[]>(BASE_API_URL, "/products-services");
}

export function createProductOrService(input: CreateProductInput): Promise<ProductOrService> {
  return request<ProductOrService>(BASE_API_URL, "/products-services", { method: "POST", body: JSON.stringify(input) });
}

export function updateProductOrService(productId: string, patch: UpdateProductInput): Promise<ProductOrService> {
  return request<ProductOrService>(BASE_API_URL, `/products-services/${productId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function deleteProductOrService(productId: string): Promise<void> {
  await request(BASE_API_URL, `/products-services/${productId}`, { method: "DELETE" });
}

/** Sets what is on the shelf now for an inventory item. */
export function adjustProductQuantity(productId: string, quantityOnHand: number): Promise<ProductOrService> {
  return request<ProductOrService>(BASE_API_URL, `/products-services/${productId}/adjust-quantity`, { method: "POST", body: JSON.stringify({ quantityOnHand }) });
}

export type ProductAuditEntry = {
  id: string;
  productId: string;
  productName: string;
  action: "CREATED" | "UPDATED" | "DELETED" | "STOCK_ADJUSTED";
  changes: { field: string; from: unknown; to: unknown }[];
  userEmail?: string;
  createdAt: string;
};

/** What changed on an item, newest first. Still there after the item is deleted. */
export function listProductAuditLog(productId: string): Promise<ProductAuditEntry[]> {
  return request<ProductAuditEntry[]>(BASE_API_URL, `/products-services/${productId}/audit-log`);
}
