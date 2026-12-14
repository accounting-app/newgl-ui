import { describe, expect, test } from "bun:test";

import { managementPrintHtml } from "./management";

describe("managementPrintHtml", () => {
  test("puts a cover first and each report on its own page", () => {
    const report = (title: string) => ({ id: title, title, period: "2026", rows: [["Income", "5.00"]], addedAt: "2026-12-14" });
    const html = managementPrintHtml("Acme <Co>", "Monthly pack", [report("Profit and Loss"), report("Balance Sheet")]);
    expect(html.match(/break-before:page/g)?.length).toBe(2);
    expect(html).toContain("Acme &lt;Co&gt;");
    expect(html.match(/<\/body>/g)?.length).toBe(1);
    expect(html).toContain("<td");
  });
});
