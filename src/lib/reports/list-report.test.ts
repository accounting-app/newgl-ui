import { describe, expect, test } from "bun:test";
import { cellText, defaultListSettings, filterRows, normalizeListSettings, sortRows, visibleColumns, type ListColumn } from "./list-report";

type Row = { name: string; price?: number; deleted: boolean };
const columns: ListColumn<Row>[] = [
  { key: "name", label: "Name", get: (r) => r.name },
  { key: "price", label: "Price", numeric: true, get: (r) => r.price ?? "" },
  { key: "deleted", label: "Deleted", get: (r) => (r.deleted ? "Yes" : "No"), options: ["Yes", "No"] }
];
const rows: Row[] = [{ name: "Tequeno", price: 0.7, deleted: false }, { name: "Services", deleted: false }, { name: "Old", price: 10, deleted: true }];

describe("list report", () => {
  test("filters: separate filters all match, conditions on one filter are alternatives", () => {
    expect(filterRows(rows, [{ field: "deleted", conditions: [{ op: "not_equals", value: "Yes" }] }], columns).map((r) => r.name)).toEqual(["Tequeno", "Services"]);
    expect(filterRows(rows, [{ field: "name", conditions: [{ op: "contains", value: "eque" }, { op: "equals", value: "old" }] }], columns).map((r) => r.name)).toEqual(["Tequeno", "Old"]);
    expect(filterRows(rows, [{ field: "price", conditions: [{ op: "greater", value: "0.5" }] }, { field: "deleted", conditions: [{ op: "equals", value: "No" }] }], columns).map((r) => r.name)).toEqual(["Tequeno"]);
    expect(filterRows(rows, [{ field: "name", conditions: [{ op: "equals", value: "" }] }], columns).length).toBe(3);
  });
  test("sorts text and numbers both ways", () => {
    expect(sortRows(rows, "name", "asc", columns).map((r) => r.name)).toEqual(["Old", "Services", "Tequeno"]);
    expect(sortRows(rows, "price", "desc", columns)[0].name).toBe("Old");
  });
  test("numbers follow the number format; an empty price is a blank or a dash", () => {
    const s = defaultListSettings(columns, ["name", "price"]);
    expect(cellText(rows[0], columns[1], s).text).toBe("0.70");
    expect(cellText(rows[1], columns[1], s).text).toBe("");
    expect(cellText(rows[1], columns[1], { ...s, emptyCells: "dash" }).text).toBe("-");
    expect(cellText(rows[2], columns[1], { ...s, decimals: 0 }).text).toBe("10");
  });
  test("settings from an older version gain new columns (off) and lose unknown ones", () => {
    const fallback = defaultListSettings(columns, ["name", "price"]);
    const old = { ...fallback, columns: [{ key: "gone", on: true }, { key: "price", on: true }] };
    const next = normalizeListSettings(old, columns, fallback);
    expect(next.columns.map((c) => c.key)).toEqual(["price", "name", "deleted"]);
    expect(visibleColumns(columns, next).map((c) => c.key)).toEqual(["price"]);
  });
});
