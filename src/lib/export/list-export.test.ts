import { describe, expect, test } from "bun:test";
import { listPrintHtml, toCsv } from "./list-export";

const data = (rows: string[][]) => ({ title: "Expenses", columns: ["Payee", "Amount"], rows });

describe("toCsv", () => {
  test("writes headings and rows, quoting commas and quotes", () => {
    expect(toCsv(data([['Acme, "Inc"', "$1,200.00"]]))).toBe('Payee,Amount\r\n"Acme, ""Inc""","$1,200.00"');
  });
  test("stops cells running as formulas", () => {
    expect(toCsv(data([["=SUM(A1)", "-cmd"]]))).toBe("Payee,Amount\r\n'=SUM(A1),'-cmd");
  });
  test("keeps negative amounts and empty markers as they are", () => {
    expect(toCsv(data([["--", "-$5.00"]]))).toBe("Payee,Amount\r\n--,-$5.00");
  });
});

describe("listPrintHtml", () => {
  test("escapes cell text", () => {
    expect(listPrintHtml(data([["<b>x</b>", "1"]]), "A & B")).toContain("<td>&lt;b&gt;x&lt;/b&gt;</td>");
    expect(listPrintHtml(data([]), "A & B")).toContain("A &amp; B");
  });
});
