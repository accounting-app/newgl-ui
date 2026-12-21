import { expect, test } from "bun:test";

import { sortRowsByTotalDesc } from "./account-hierarchy";
test("sorts siblings by size, keeping children under their parent", () => {
  const rows = [
    { label: "A", fullName: "A", amount: 10, depth: 0, hasChildren: true },
    { label: "a1", fullName: "A:a1", amount: 3, depth: 1, hasChildren: false },
    { label: "a2", fullName: "A:a2", amount: 7, depth: 1, hasChildren: false },
    { label: "B", fullName: "B", amount: 50, depth: 0, hasChildren: false }
  ];
  expect(sortRowsByTotalDesc(rows).map((r) => r.fullName)).toEqual(["B", "A", "A:a2", "A:a1"]);
});
