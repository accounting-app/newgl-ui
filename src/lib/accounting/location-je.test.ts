import { describe, expect, test } from "bun:test";

import { locationMovePostings } from "./location-je";

const available = new Map([["rent", 10000]]);
const move = (amount: string, location: string) => ({ accountId: "rent", amount, location });

describe("locationMovePostings", () => {
  test("debits each new location and credits the expense's own", () => {
    const built = locationMovePostings([move("30", "North"), move("20.50", "South"), move("", "")], "Online", available);
    expect(built.ok && built.postings.map((p) => [p.type, p.amount, p.details?.location])).toEqual([
      ["DEBIT", 30, "North"],
      ["CREDIT", 30, "Online"],
      ["DEBIT", 20.5, "South"],
      ["CREDIT", 20.5, "Online"]
    ]);
  });

  test("leaves the credit without a location when the expense has none", () => {
    const built = locationMovePostings([move("5", "North")], "", available);
    expect(built.ok && built.postings[1]!.details).toBeUndefined();
  });

  test("refuses too much, the same location and half-filled rows", () => {
    expect(locationMovePostings([move("60", "North"), move("50", "South")], "", available).ok).toBe(false);
    expect(locationMovePostings([move("5", "online")], "Online", available).ok).toBe(false);
    expect(locationMovePostings([move("5", "")], "", available).ok).toBe(false);
    expect(locationMovePostings([], "", available).ok).toBe(false);
  });
});
