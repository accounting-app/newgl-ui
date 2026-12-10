import { describe, expect, test } from "bun:test";
import { removeReport, reportsOfType, saveReport } from "./saved-reports";

describe("saved reports", () => {
  test("adds, then updates by type and name", () => {
    let list = saveReport([], { name: "Q1", reportType: "pl", state: 1 }, "a", "t1");
    list = saveReport(list, { name: " q1 ", reportType: "pl", state: 2 }, "b", "t2");
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: "a", name: "q1", state: 2, savedAt: "t2" });
  });
  test("same name on another report is separate", () => {
    const list = saveReport(saveReport([], { name: "Q1", reportType: "pl", state: 1 }, "a", "t"), { name: "Q1", reportType: "bs", state: 1 }, "b", "t");
    expect(reportsOfType(list, "bs").map((r) => r.id)).toEqual(["b"]);
  });
  test("removes", () => expect(removeReport([{ id: "a", name: "x", reportType: "pl", savedAt: "", state: 0 }], "a")).toEqual([]));
});
