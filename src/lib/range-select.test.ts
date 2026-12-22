import { describe, expect, test } from "bun:test";
import { rangeToggle } from "@/lib/range-select";

const ids = ["a", "b", "c", "d", "e"];

describe("rangeToggle", () => {
  test("a plain click ticks only that row", () => {
    expect([...rangeToggle(ids, new Set(), null, "c", false, true)]).toEqual(["c"]);
  });
  test("Shift ticks every row from the last one to this one, either direction", () => {
    expect([...rangeToggle(ids, new Set(["b"]), "b", "d", true, true)].sort()).toEqual(["b", "c", "d"]);
    expect([...rangeToggle(ids, new Set(["d"]), "d", "b", true, true)].sort()).toEqual(["b", "c", "d"]);
  });
  test("Shift while unticking clears the range", () => {
    expect([...rangeToggle(ids, new Set(ids), "a", "c", true, false)].sort()).toEqual(["d", "e"]);
  });
  test("Shift with no earlier tick, or an unknown row, falls back to one row", () => {
    expect([...rangeToggle(ids, new Set(), null, "c", true, true)]).toEqual(["c"]);
    expect([...rangeToggle(ids, new Set(), "zz", "c", true, true)]).toEqual(["c"]);
  });
  test("rows outside the range keep their state", () => {
    expect([...rangeToggle(ids, new Set(["a", "e"]), "b", "c", true, true)].sort()).toEqual(["a", "b", "c", "e"]);
  });
});
