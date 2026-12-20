import { describe, expect, test } from "bun:test";
import { cellText, conditionNeedsValue, conditionOptions, defaultListSettings, filterRows, normalizeListSettings, sortRows, visibleColumns, type ListColumn } from "./list-report";
import { presetRange } from "./date-presets";

type Row = { name: string; price?: number; deleted: boolean; created: string };
const columns: ListColumn<Row>[] = [
  { key: "name", label: "Name", get: (r) => r.name, filter: { kind: "item", options: [] } },
  { key: "price", label: "Price", numeric: true, get: (r) => r.price ?? "" },
  { key: "deleted", label: "Deleted", get: (r) => (r.deleted ? "Yes" : "No"), filter: { kind: "boolean", options: ["Yes", "No"] } },
  { key: "created", label: "Created on", get: (r) => r.created, filter: { kind: "date" } }
];
const rows: Row[] = [
  { name: "Tequeno", price: 0.7, deleted: false, created: "2026-12-15" },
  { name: "Services", deleted: false, created: "2026-11-02" },
  { name: "Services:Setup", deleted: true, created: "" }
];
const names = (list: Row[]) => list.map((r) => r.name);
const filt = (field: string, op: string, value = "", value2?: string) => [{ field, conditions: [{ op, value, value2 }] }];
const today = new Date(2026, 11, 20); // Sunday, 20 Dec 2026

describe("list report filters", () => {
  test("Deleted: not equals Yes keeps the active ones", () => {
    expect(names(filterRows(rows, filt("deleted", "not_equals", "Yes"), columns, today))).toEqual(["Tequeno", "Services"]);
  });
  test("Product/Service: equals, not equals, empty, and including sub-items", () => {
    expect(names(filterRows(rows, filt("name", "equals", "services"), columns, today))).toEqual(["Services"]);
    expect(names(filterRows(rows, filt("name", "equals_sub", "Services"), columns, today))).toEqual(["Services", "Services:Setup"]);
    expect(names(filterRows(rows, filt("name", "not_equals_sub", "Services"), columns, today))).toEqual(["Tequeno"]);
    expect(names(filterRows(rows, filt("created", "is_empty"), columns, today))).toEqual(["Services:Setup"]);
    expect(names(filterRows(rows, filt("created", "is_not_empty"), columns, today))).toEqual(["Tequeno", "Services"]);
  });
  test("dates: presets, custom range and comparisons", () => {
    expect(names(filterRows(rows, filt("created", "preset:this_month"), columns, today))).toEqual(["Tequeno"]);
    expect(names(filterRows(rows, filt("created", "preset:last_month"), columns, today))).toEqual(["Services"]);
    expect(names(filterRows(rows, filt("created", "preset:custom", "2026-11-01", "2026-11-30"), columns, today))).toEqual(["Services"]);
    expect(names(filterRows(rows, filt("created", "preset:all_dates"), columns, today))).toEqual(names(rows));
    expect(names(filterRows(rows, filt("created", "gt", "2026-12-01"), columns, today))).toEqual(["Tequeno"]);
    expect(names(filterRows(rows, filt("created", "lte", "2026-11-02"), columns, today))).toEqual(["Services"]);
    expect(names(filterRows(rows, filt("created", "equals", "2026-12-15"), columns, today))).toEqual(["Tequeno"]);
  });
  test("a condition still waiting for its value, or two on one filter, behave", () => {
    expect(filterRows(rows, filt("name", "equals", ""), columns, today).length).toBe(3);
    expect(names(filterRows(rows, [{ field: "name", conditions: [{ op: "equals", value: "Tequeno" }, { op: "equals", value: "Services" }] }], columns, today))).toEqual(["Tequeno", "Services"]);
  });
  test("condition lists per kind", () => {
    expect(conditionOptions("boolean").map((o) => o.value)).toEqual(["equals", "not_equals"]);
    expect(conditionOptions("item").map((o) => o.value)).toEqual(["equals", "not_equals", "is_empty", "is_not_empty", "equals_sub", "not_equals_sub"]);
    expect(conditionOptions("date")[0].label).toBe("All Dates");
    expect(conditionNeedsValue("preset:this_month")).toBe("none");
    expect(conditionNeedsValue("preset:custom")).toBe("range");
    expect(conditionNeedsValue("gt")).toBe("one");
  });
  test("date presets", () => {
    expect(presetRange("this_week", today)).toEqual({ from: "2026-12-20", to: "2026-12-26" });
    expect(presetRange("last_quarter", today)).toEqual({ from: "2026-07-01", to: "2026-09-30" });
    expect(presetRange("this_year_to_last_month", today)).toEqual({ from: "2026-01-01", to: "2026-11-30" });
    expect(presetRange("next_quarter", today)).toEqual({ from: "2027-01-01", to: "2027-03-31" });
    expect(presetRange("custom", today)).toBeNull();
  });
});

describe("list report display", () => {
  test("sorts text and numbers both ways", () => {
    expect(names(sortRows(rows, "name", "asc", columns))).toEqual(["Services", "Services:Setup", "Tequeno"]);
    expect(sortRows(rows, "price", "desc", columns)[0].name).toBe("Tequeno");
  });
  test("numbers follow the number format; an empty price is a blank or a dash", () => {
    const s = defaultListSettings(columns, ["name", "price"]);
    expect(cellText(rows[0], columns[1], s).text).toBe("0.70");
    expect(cellText(rows[1], columns[1], s).text).toBe("");
    expect(cellText(rows[1], columns[1], { ...s, emptyCells: "dash" }).text).toBe("-");
    expect(cellText(rows[0], columns[1], { ...s, decimals: 0 }).text).toBe("1");
  });
  test("settings from an older version gain new columns (off) and lose unknown ones", () => {
    const fallback = defaultListSettings(columns, ["name", "price"]);
    const old = { ...fallback, columns: [{ key: "gone", on: true }, { key: "price", on: true }] };
    const next = normalizeListSettings(old, columns, fallback);
    expect(next.columns.map((c) => c.key)).toEqual(["price", "name", "deleted", "created"]);
    expect(visibleColumns(columns, next).map((c) => c.key)).toEqual(["price"]);
  });
});
