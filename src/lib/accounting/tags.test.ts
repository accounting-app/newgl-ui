import { describe, expect, test } from "bun:test";
import { joinTags, parseTags, tagsToMemo } from "./tags";

describe("tags", () => {
  test("parses, trims and drops repeats", () => expect(parseTags(" a, b ,A,,c")).toEqual(["a", "b", "c"]));
  test("nothing gives no tags", () => expect(parseTags(undefined)).toEqual([]));
  test("joins with commas", () => expect(joinTags(["a", "b"])).toBe("a, b"));
  test("copies to the memo once", () => {
    const once = tagsToMemo("Lunch", ["x", "y"]);
    expect(once).toBe("Lunch\nTags: x, y");
    expect(tagsToMemo(once, ["x", "y"])).toBe(once);
    expect(tagsToMemo("", ["x"])).toBe("Tags: x");
    expect(tagsToMemo("Lunch", [])).toBe("Lunch");
  });
});

import { withTags } from "./tags";
describe("withTags", () => {
  test("sets, replaces and removes", () => {
    expect(withTags(undefined, "a, b")).toEqual({ tags: "a, b" });
    expect(withTags({ mailing: "x", tags: "old" }, "new")).toEqual({ mailing: "x", tags: "new" });
    expect(withTags({ tags: "old" }, "")).toBeUndefined();
    expect(withTags({ mailing: "x", tags: "old" }, " ")).toEqual({ mailing: "x" });
  });
});
