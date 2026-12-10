import { describe, expect, test } from "bun:test";
import { DEFAULT_MILEAGE_SETTINGS as base, addFavorite, primaryVehicle, removeVehicle } from "./mileage-settings";

const two = { ...base, vehicles: [{ id: "a", name: "Van" }, { id: "b", name: "Car" }], primaryVehicleId: "a" };

test("primaryVehicle falls back to the first vehicle", () => {
  expect(primaryVehicle(two).name).toBe("Van");
  expect(primaryVehicle({ ...two, primaryVehicleId: "gone" }).name).toBe("Van");
});
describe("removeVehicle", () => {
  test("moves the primary when it is removed", () => expect(removeVehicle(two, "a").primaryVehicleId).toBe("b"));
  test("keeps the last vehicle", () => expect(removeVehicle(base, "default")).toBe(base));
});
test("addFavorite ignores blanks and duplicates", () => {
  const one = addFavorite(base, " Office ");
  expect(one.favoriteLocations).toEqual(["Office"]);
  expect(addFavorite(one, "office")).toBe(one);
  expect(addFavorite(one, "  ")).toBe(one);
});
