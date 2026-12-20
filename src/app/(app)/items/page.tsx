import type { Metadata } from "next";
import { ProductsServicesPage } from "@/components/sales/products-services-page";

export const metadata: Metadata = {
  title: "Products & Services"
};

// QBO's own address: /app/items?jobId=sales-payments (&itemId=new&itemType=SERVICE opens the add form).
export default function ItemsRoute() {
  return <ProductsServicesPage />;
}
