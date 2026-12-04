import { describe, expect, test } from "bun:test";
import type { Vendor } from "@/lib/services/vendors-service";
import { emptyVendorForm, vendorFormFromVendor, vendorInputFromForm, vendorPatchFromForm } from "./vendor-form";

const vendor: Vendor = { id: "v1", name: "Airtek", email: "a@b.co", city: "Miami", terms: "NET_30", achRouting: "021000021", achAccountLast4: "6789", is1099Contractor: false, w9Received: false, status: "ACTIVE", createdAt: "2026-01-01" };

describe("vendor form", () => {
  test("a new vendor needs only a name; empty fields are left out", () => {
    expect(vendorInputFromForm({ ...emptyVendorForm(), name: "  Just A Name " })).toEqual({ name: "Just A Name", is1099Contractor: false });
  });
  test("a new vendor sends what was filled in, with the account number cleaned", () => {
    const input = vendorInputFromForm({ ...emptyVendorForm(), name: "V", email: "x@y.co", terms: "NET_15", achRouting: "021000021", achAccountNumber: "0001 2345-6789", is1099Contractor: true });
    expect(input).toEqual({ name: "V", email: "x@y.co", terms: "NET_15", achRouting: "021000021", achAccountNumber: "000123456789", is1099Contractor: true });
  });
  test("an edit sends only what changed, and emptied fields as null", () => {
    const form = { ...vendorFormFromVendor(vendor), phone: "555-0100", email: "", terms: "" as const };
    expect(vendorPatchFromForm(vendor, form)).toEqual({ phone: "555-0100", email: null, terms: null });
  });
  test("an unchanged form sends nothing; the saved account number is never read back", () => {
    const form = vendorFormFromVendor(vendor);
    expect(form.achAccountNumber).toBe("");
    expect(vendorPatchFromForm(vendor, form)).toEqual({});
  });
  test("a new account number is sent; renaming sends the name", () => {
    const patch = vendorPatchFromForm(vendor, { ...vendorFormFromVendor(vendor), name: "Airtek Inc", achAccountNumber: "123456789" });
    expect(patch).toEqual({ name: "Airtek Inc", achAccountNumber: "123456789" });
  });
  test("a vendor with only the old one-line address starts the street from it", () => {
    expect(vendorFormFromVendor({ ...vendor, city: undefined, address: "1 Main St, Miami" }).street1).toBe("1 Main St, Miami");
  });
});
