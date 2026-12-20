import type { Metadata } from "next";
import { ProductCategoriesPage } from "@/components/sales/product-categories-page";

export const metadata: Metadata = {
  title: "Manage product categories"
};

// QBO's own address: /app/categories.
export default function CategoriesRoute() {
  return <ProductCategoriesPage />;
}
