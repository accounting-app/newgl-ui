import { describe, expect, test } from "bun:test";
import { composeAddress } from "./contact-extras";

describe("composeAddress", () => {
  test("joins the parts the way QuickBooks shows them", () => {
    expect(composeAddress({ street1: "Av. 4 Bella Vista", city: "Maracaibo", state: "Zulia", zip: "4001", country: "Venezuela" })).toBe("Av. 4 Bella Vista, Maracaibo, Zulia 4001, Venezuela");
  });
  test("skips empty and blank parts", () => {
    expect(composeAddress({ street1: "  ", city: "Miami", state: "", zip: "33101" })).toBe("Miami, 33101");
  });
  test("returns undefined when nothing is filled in", () => {
    expect(composeAddress({})).toBeUndefined();
  });
});
