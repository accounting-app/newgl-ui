import { describe, expect, test } from "bun:test";
import { rowsToCsv, rowsToTsv } from "@/lib/reports/table-export";

describe("table export", () => {
  const rows = [["", "Total"], ["  Sales", "1,000.00"], ['Say "hi"', "$5.00"]];

  test("csv quotes every cell and doubles quotes", () => {
    expect(rowsToCsv(rows)).toBe('"","Total"\n"  Sales","1,000.00"\n"Say ""hi""","$5.00"');
  });

  test("tsv is tab separated for pasting into a spreadsheet", () => {
    expect(rowsToTsv(rows)).toBe("\tTotal\n  Sales\t1,000.00\nSay \"hi\"\t$5.00");
  });
});
