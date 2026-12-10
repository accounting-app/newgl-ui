import { describe, expect, test } from "bun:test";
import { DEFAULT_REPORT_SETTINGS, formatReportAmount, sectionTitle, type ReportSettings } from "@/lib/reports/report-settings";

const withData = (data: Partial<ReportSettings["data"]>, visual: Partial<ReportSettings["visual"]> = {}): ReportSettings => ({
  data: { ...DEFAULT_REPORT_SETTINGS.data, ...data },
  visual: { ...DEFAULT_REPORT_SETTINGS.visual, ...visual }
});

describe("formatReportAmount", () => {
  test("rows are plain numbers and totals carry the currency symbol", () => {
    expect(formatReportAmount(1167, DEFAULT_REPORT_SETTINGS, false).text).toBe("1,167.00");
    expect(formatReportAmount(1688, DEFAULT_REPORT_SETTINGS, true).text).toBe("$1,688.00");
  });

  test("keeps the sign of negative amounts", () => {
    expect(formatReportAmount(-700, DEFAULT_REPORT_SETTINGS, false)).toEqual({ text: "-700.00", negative: true });
    expect(formatReportAmount(-700, DEFAULT_REPORT_SETTINGS, true).text).toBe("-$700.00");
  });

  test("negative formats, hidden currency, divide by 1000 and rounding", () => {
    expect(formatReportAmount(-5, withData({ negative: "parens" }), false).text).toBe("(5.00)");
    expect(formatReportAmount(-5, withData({ negative: "trailing" }), false).text).toBe("5.00-");
    expect(formatReportAmount(2500, withData({ hideCurrency: true }), true).text).toBe("2,500.00");
    expect(formatReportAmount(2500, withData({ divideBy1000: true, decimals: 1 }), true).text).toBe("$2.5");
    expect(formatReportAmount(1234.56, withData({ decimals: 0 }), false).text).toBe("1,235");
  });

  test("a zero row is an empty cell, a zero total is not", () => {
    expect(formatReportAmount(0, DEFAULT_REPORT_SETTINGS, false).text).toBe("");
    expect(formatReportAmount(0, withData({}, { emptyCells: "dash" }), false).text).toBe("-");
    expect(formatReportAmount(0, DEFAULT_REPORT_SETTINGS, true).text).toBe("$0.00");
  });
});

describe("sectionTitle", () => {
  test("uses the custom title when one is typed, otherwise the default", () => {
    expect(sectionTitle(withData({ titles: { income: " Revenue " } }), "income")).toBe("Revenue");
    expect(sectionTitle(withData({ titles: { income: "  " } }), "income")).toBe("Income");
    expect(sectionTitle(DEFAULT_REPORT_SETTINGS, "netIncome")).toBe("Net Income");
  });
});

describe("preparedText", () => {
  const now = new Date(2026, 11, 9, 10, 34);

  test("writes the date, the time with its offset, or neither", async () => {
    const { preparedText } = await import("@/lib/reports/report-settings");
    expect(preparedText(now, { date: true, time: false })).toBe("Wednesday, December 9, 2026");
    expect(preparedText(now, { date: false, time: true })).toMatch(/^10:34\sAM GMT[+-]\d\d:\d\d$/);
    expect(preparedText(now, { date: false, time: false })).toBe("");
  });
});
