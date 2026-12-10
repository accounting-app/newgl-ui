import { describe, expect, test } from "bun:test";
import { planW9Import, vendorContactCsv } from "./contacts-and-w9";

const vendors = [{ id: "1", name: "Zed Co", email: "z@x.com", address: "1 Main, Town" }, { id: "2", name: "Acme", phone: "555" }];

describe("vendor contact list", () => {
  test("sorted, quoted and without tax ids", () => {
    const csv = vendorContactCsv([{ ...vendors[0], taxId: "123-45-6789" }, vendors[1]]);
    expect(csv.split("\n")[1]).toBe('"Acme","","","555",""');
    expect(csv).toContain('"1 Main, Town"');
    expect(csv).not.toContain("123-45-6789");
  });
});

describe("W-9 import", () => {
  test("matches by name, formats the TIN, reports problems", () => {
    const text = 'Vendor,TIN,Address\nacme,123456789,"5 Oak, City"\nZed Co,12-34,\nNobody,111223333,';
    const { updates, messages } = planW9Import(text, vendors);
    expect(updates).toEqual([{ vendorId: "2", patch: { taxId: "123-45-6789", address: "5 Oak, City", w9Received: true } }]);
    expect(messages).toEqual(["Row 3: Zed Co needs a 9-digit TIN.", 'Row 4: no vendor named "Nobody".']);
  });
  test("needs the columns", () => {
    expect(planW9Import("a,b\n1,2", vendors).messages[0]).toContain("Vendor");
  });
});
