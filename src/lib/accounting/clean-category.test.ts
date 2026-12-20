import { expect, test } from "bun:test";
import { cleanCategoryName } from "./clean-category";

test("cleans nested category names", () => {
  expect(cleanCategoryName("1234 Travel Expenses: Meals")).toBe("1234 Meals");
  expect(cleanCategoryName("Travel: Meals")).toBe("Meals");
  expect(cleanCategoryName("Meals")).toBe("Meals");
  expect(cleanCategoryName("6000 A: B: C")).toBe("6000 C");
});
