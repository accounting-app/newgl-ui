import type { ListData } from "@/lib/export/list-export";
import type { CreateMileageEntryInput, MileageEntry } from "@/lib/services/mileage-service";

export const TRIP_COLUMNS = ["Date", "Miles", "Type", "Start point", "End point", "Purpose", "Rate per mile"];

/** The trips as the table QuickBooks' "Download my trips" gives, oldest first. */
export function tripsToList(entries: MileageEntry[]): ListData {
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [e.date, String(e.miles), e.type === "BUSINESS" ? "Business" : "Personal", e.startAddress ?? "", e.endAddress ?? "", e.purpose ?? "", String(e.ratePerMile)]);
  return { title: "Mileage trips", columns: TRIP_COLUMNS, rows };
}

/** Splits CSV text into rows of cells; quoted cells may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

function toIsoDate(value: string): string | null {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  return us ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}` : null;
}

/** Reads a trips file: a header row naming Date and Miles (Type, Start point, End point, Purpose and Rate per mile are optional). */
export function parseTripsCsv(text: string, defaultRate: number): { trips: CreateMileageEntryInput[]; errors: string[] } {
  const [header, ...body] = parseCsv(text);
  if (!header) return { trips: [], errors: ["The file is empty."] };
  const index = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const col = { date: index("Date"), miles: index("Miles"), type: index("Type"), start: index("Start point"), end: index("End point"), purpose: index("Purpose"), rate: index("Rate per mile") };
  if (col.date < 0 || col.miles < 0) return { trips: [], errors: ['The first row must name the columns, including "Date" and "Miles".'] };
  const trips: CreateMileageEntryInput[] = [];
  const errors: string[] = [];
  body.forEach((cells, i) => {
    const line = i + 2;
    const get = (c: number) => (c >= 0 ? (cells[c] ?? "").trim() : "");
    const date = toIsoDate(get(col.date));
    const miles = Number(get(col.miles));
    if (!date) return void errors.push(`Row ${line}: the date "${get(col.date)}" is not YYYY-MM-DD or MM/DD/YYYY.`);
    if (!Number.isFinite(miles) || miles <= 0) return void errors.push(`Row ${line}: the miles must be more than zero.`);
    const type = get(col.type).toLowerCase() === "personal" ? "PERSONAL" : "BUSINESS";
    const purpose = get(col.purpose);
    if (type === "BUSINESS" && !purpose) return void errors.push(`Row ${line}: a business trip needs a purpose.`);
    const rate = get(col.rate) ? Number(get(col.rate)) : defaultRate;
    if (!Number.isFinite(rate) || rate < 0) return void errors.push(`Row ${line}: the rate per mile is not a number.`);
    trips.push({ date, miles, ratePerMile: rate, type, startAddress: get(col.start) || undefined, endAddress: get(col.end) || undefined, purpose: purpose || undefined });
  });
  return { trips, errors };
}
