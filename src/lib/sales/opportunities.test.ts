import { describe, expect, test } from "bun:test";
import { pipelineSummary, type Opportunity } from "./opportunities";

const o = (stage: Opportunity["stage"], value: number): Opportunity => ({ id: stage + value, name: "x", customer: "c", value, stage, expectedClose: "", createdAt: "" });

describe("pipelineSummary", () => {
  test("counts what is still open", () => {
    expect(pipelineSummary([o("LEAD", 100), o("QUOTED", 50.5), o("WON", 300), o("LOST", 999)])).toEqual({ open: 2, openValue: 150.5, wonValue: 300 });
  });
  test("empty", () => expect(pipelineSummary([])).toEqual({ open: 0, openValue: 0, wonValue: 0 }));
});
