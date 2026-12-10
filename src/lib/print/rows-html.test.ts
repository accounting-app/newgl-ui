import { describe, expect, test } from "bun:test";
import { reportRowsHtml } from "./rows-html";

describe("reportRowsHtml", () => {
  test("headings, escaped cells, numbers on the right, blank rows skipped", () => {
    const html = reportRowsHtml(["Acme <Co>", "Profit and Loss"], [["Income", ""], ["", ""], ["Sales & more", "$1,000.00"]]);
    expect(html).toContain("<h2");
    expect(html).toContain("Acme &lt;Co&gt;");
    expect(html).toContain("Sales &amp; more");
    expect(html.match(/<tr>/g)?.length).toBe(2);
    expect(html).toContain("text-align:right;");
  });
});
