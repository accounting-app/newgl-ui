"use client";

import { useCallback, useEffect, useState } from "react";
import { createProductCategory, listProductCategories, type ProductCategory } from "@/lib/services/product-categories-service";

/** The company's product and service categories, with a way to add one. */
export function useProductCategories() {
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const refresh = useCallback(async () => {
    try {
      setCategories(await listProductCategories());
    } catch {
      setCategories([]);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const add = useCallback(async (name: string) => {
    const created = await createProductCategory(name);
    setCategories((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)));
    return created;
  }, []);
  return { categories, add, refresh };
}
