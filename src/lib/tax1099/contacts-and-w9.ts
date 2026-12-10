import { parseCsv } from "@/lib/mileage/trips-csv";

type VendorLike = { id: string; name: string; companyName?: string; email?: string; phone?: string; address?: string; taxId?: string; w9Received?: boolean };

export const csvCell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const csvLine = (cells: unknown[]) => cells.map(csvCell).join(",");

/** The vendor contact list: how to reach each recipient. The taxpayer ID is left out on purpose. */
export function vendorContactCsv(vendors: VendorLike[]): string {
  const header = csvLine(["Vendor", "Company", "Email", "Phone", "Address"]);
  const rows = [...vendors].sort((a, b) => a.name.localeCompare(b.name)).map((v) => csvLine([v.name, v.companyName, v.email, v.phone, v.address]));
  return [header, ...rows].join("\n") + "\n";
}

export type W9Update = { vendorId: string; patch: { taxId?: string; address?: string; w9Received: true } };

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const digitsOnly = (value: string) => value.replace(/\D/g, "");

/**
 * W-9 info from a spreadsheet: columns named Vendor (or Name), TIN (or SSN, EIN, Tax ID) and optionally Address.
 * Rows match a vendor by name; an unreadable TIN (not 9 digits) is skipped with a message, never saved.
 */
export function planW9Import(text: string, vendors: VendorLike[]): { updates: W9Update[]; messages: string[] } {
  const [header, ...body] = parseCsv(text);
  if (!header) return { updates: [], messages: ["The file is empty."] };
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h.trim().toLowerCase()));
  const nameCol = col("vendor", "name", "recipient", "full name");
  const tinCol = col("tin", "ssn", "ein", "tax id", "tin/ssn", "taxpayer id");
  const addressCol = col("address");
  if (nameCol < 0 || tinCol < 0) return { updates: [], messages: ['The first row must name the columns, including "Vendor" and "TIN".'] };
  const updates: W9Update[] = [];
  const messages: string[] = [];
  body.forEach((cells, i) => {
    const line = i + 2;
    const name = (cells[nameCol] ?? "").trim();
    const vendor = vendors.find((v) => norm(v.name) === norm(name));
    if (!vendor) return messages.push(`Row ${line}: no vendor named "${name}".`);
    const digits = digitsOnly(cells[tinCol] ?? "");
    if (digits.length !== 9) return messages.push(`Row ${line}: ${name} needs a 9-digit TIN.`);
    const address = addressCol >= 0 ? (cells[addressCol] ?? "").trim() : "";
    updates.push({ vendorId: vendor.id, patch: { taxId: `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`, ...(address ? { address } : {}), w9Received: true } });
  });
  return { updates, messages };
}
