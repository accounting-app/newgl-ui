import type { Metadata } from "next";
import { ProductCategoriesPage } from "@/components/sales/product-categories-page";

export const metadata: Metadata = {
  title: "Manage product categories"
};

export default function ProductCategoriesRoute() {
  return <ProductCategoriesPage />;
}
