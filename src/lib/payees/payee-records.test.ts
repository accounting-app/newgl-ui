import { describe, expect, test } from "bun:test";
import { contactDetails, termsValueFromLabel } from "./payee-records";

const blank = { companyName: "", email: "", phoneNumber: "", title: "", firstName: "", middleName: "", lastName: "", suffix: "", cc: "", bcc: "", mobileNumber: "", fax: "", other: "", website: "", nameOnChecks: "", street1: "", street2: "", city: "", state: "", zip: "", country: "", notes: "", terms: "" };

describe("contactDetails", () => {
  test("keeps what was typed and drops the empty fields", () => {
    const d = contactDetails({ ...blank, companyName: "Acme", email: "a@acme.co", phoneNumber: " 555-0100 ", city: "Miami", zip: "33101", terms: "Net 30", website: "acme.co" }, " 12-345 ");
    expect(d.companyName).toBe("Acme");
    expect(d.phone).toBe("555-0100");
    expect(d.taxId).toBe("12-345");
    expect(d.address).toBe("Miami, 33101");
    expect(d.extras).toEqual({ city: "Miami", zip: "33101", terms: "NET_30", website: "acme.co" });
  });
  test("an empty form gives no details", () => {
    const d = contactDetails(blank);
    expect(d).toEqual({ companyName: undefined, email: undefined, phone: undefined, address: undefined, taxId: undefined, extras: undefined });
  });
  test("maps terms labels", () => {
    expect(termsValueFromLabel("Due on receipt")).toBe("RECEIPT");
    expect(termsValueFromLabel("Whenever")).toBeUndefined();
  });
});
