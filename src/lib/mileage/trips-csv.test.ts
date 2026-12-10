import { describe, expect, test } from "bun:test";
import { parseCsv, parseTripsCsv, tripsToList } from "./trips-csv";
import { toCsv } from "@/lib/export/list-export";
import type { MileageEntry } from "@/lib/services/mileage-service";

const entry = (over: Partial<MileageEntry>): MileageEntry => ({ id: "1", date: "2026-03-02", miles: 12.5, ratePerMile: 0.725, type: "BUSINESS", purpose: "Client, visit", createdAt: "", ...over });

describe("parseCsv", () => {
  test("quoted commas, quotes and line breaks", () => {
    expect(parseCsv('a,"b,c","d ""x"""\r\n1,2,3\n')).toEqual([["a", "b,c", 'd "x"'], ["1", "2", "3"]]);
  });
});

describe("parseTripsCsv", () => {
  test("round-trips what Download writes", () => {
    const csv = toCsv(tripsToList([entry({}), entry({ id: "2", date: "2026-03-01", type: "PERSONAL", purpose: undefined, miles: 3 })]));
    const { trips, errors } = parseTripsCsv(csv, 0.7);
    expect(errors).toEqual([]);
    expect(trips.map((t) => [t.date, t.miles, t.type, t.purpose])).toEqual([["2026-03-01", 3, "PERSONAL", undefined], ["2026-03-02", 12.5, "BUSINESS", "Client, visit"]]);
  });
  test("US dates, default rate, and row problems", () => {
    const { trips, errors } = parseTripsCsv("Date,Miles,Purpose\n03/05/2026,10,Visit\nbad,5,x\n03/06/2026,0,x\n03/07/2026,4,", 0.7);
    expect(trips).toEqual([{ date: "2026-03-05", miles: 10, ratePerMile: 0.7, type: "BUSINESS", startAddress: undefined, endAddress: undefined, purpose: "Visit" }]);
    expect(errors).toHaveLength(3);
  });
  test("needs the Date and Miles columns", () => {
    expect(parseTripsCsv("Day,Distance\n1,2", 0.7).errors[0]).toContain("Date");
  });
});
