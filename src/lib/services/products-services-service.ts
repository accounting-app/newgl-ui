import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Products & Services catalog for the caller's CURRENTLY ACTIVE company
// (see newgl-api's products-services.ts). Phase 1.5, Step 6.
export type ProductServiceType = "SERVICE" | "PRODUCT";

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
};

export type UpdateProductInput = Partial<Omit<CreateProductInput, "sku" | "category" | "purchaseDescription" | "purchaseCost" | "expenseAccountId" | "preferredVendorId">> & { status?: "ACTIVE" | "ARCHIVED"; sku?: string | null; category?: string | null; purchaseDescription?: string | null; purchaseCost?: number | null; expenseAccountId?: string | null; preferredVendorId?: string | null };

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
