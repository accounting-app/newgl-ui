import { describe, expect, test } from "bun:test";
import { customerFormFromCustomer, customerInputFromForm, customerPatchFromForm, emptyCustomerForm } from "./customer-form";
import type { Customer } from "@/lib/services/customers-service";

const base: Customer = {
  id: "c1",
  name: "Jane",
  email: "jane@example.com",
  phone: "555",
  address: "1 Main St, Austin",
  shippingSameAsBilling: true,
  isSubCustomer: false,
  billWithParent: false,
  emailMarketingConsent: false,
  taxExempt: false,
  status: "ACTIVE",
  createdAt: "2026-01-01"
};

describe("customer form", () => {
  test("a new customer sends only what was filled in", () => {
    const form = { ...emptyCustomerForm(), name: " Jane ", email: "j@x.co", city: "Austin", terms: "NET_30" as const };
    expect(customerInputFromForm(form)).toEqual({ name: "Jane", shippingSameAsBilling: true, email: "j@x.co", city: "Austin", language: "English", terms: "NET_30" });
  });

  test("shipping parts are left out while shipping is the same as billing", () => {
    const form = { ...emptyCustomerForm(), name: "A", shippingCity: "Reno" };
    expect(customerInputFromForm(form).shippingCity).toBeUndefined();
    expect(customerInputFromForm({ ...form, shippingSameAsBilling: false }).shippingCity).toBe("Reno");
  });

  test("a sub-customer sends its parent only when one is picked", () => {
    const form = { ...emptyCustomerForm(), name: "Child", isSubCustomer: true };
    expect(customerInputFromForm(form).isSubCustomer).toBeUndefined();
    expect(customerInputFromForm({ ...form, parentCustomerId: "p1", billWithParent: true })).toMatchObject({ isSubCustomer: true, parentCustomerId: "p1", billWithParent: true });
  });

  test("an unchanged form makes an empty patch", () => {
    expect(customerPatchFromForm(base, customerFormFromCustomer(base))).toEqual({});
  });

  test("an old one-line address starts the street, and an unchanged street makes no patch", () => {
    const form = customerFormFromCustomer(base);
    expect(form.street1).toBe("1 Main St, Austin");
    expect(customerPatchFromForm(base, form).street1).toBeUndefined();
  });

  test("emptied fields are sent as null, edited ones as text", () => {
    const form = { ...customerFormFromCustomer(base), email: "", phone: " 556 " };
    expect(customerPatchFromForm(base, form)).toEqual({ email: null, phone: "556" });
  });

  test("turning sub-customer off clears the parent", () => {
    const sub: Customer = { ...base, isSubCustomer: true, parentCustomerId: "p1" };
    const form = { ...customerFormFromCustomer(sub), isSubCustomer: false };
    expect(customerPatchFromForm(sub, form)).toEqual({ isSubCustomer: false, parentCustomerId: null, billWithParent: false });
  });
});
