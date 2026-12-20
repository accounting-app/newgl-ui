import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Product and service categories (newgl-api product-categories.ts). A sub-category's name is "Parent:Child".
export type ProductCategory = { id: string; name: string; createdAt: string };

export function listProductCategories(): Promise<ProductCategory[]> {
  return request<ProductCategory[]>(BASE_API_URL, "/product-categories");
}
export function createProductCategory(name: string): Promise<ProductCategory> {
  return request<ProductCategory>(BASE_API_URL, "/product-categories", { method: "POST", body: JSON.stringify({ name }) });
}
export function renameProductCategory(id: string, name: string): Promise<ProductCategory> {
  return request<ProductCategory>(BASE_API_URL, `/product-categories/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });
}
export async function deleteProductCategory(id: string): Promise<void> {
  await request(BASE_API_URL, `/product-categories/${id}`, { method: "DELETE" });
}
