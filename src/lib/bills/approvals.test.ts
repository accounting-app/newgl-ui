import { describe, expect, test } from "bun:test";
import { approvalLabel, approve, pendingCount, waitingFor } from "./approvals";

const both = { billApproval: true, paymentApproval: true };

describe("bill approvals", () => {
  test("nothing is needed when both are off", () => {
    expect(waitingFor({ billApproval: false, paymentApproval: false }, {}, "a")).toBeNull();
    expect(approvalLabel({ billApproval: false, paymentApproval: false }, {}, "a")).toBe("");
  });
  test("bill approval comes before payment approval", () => {
    let state = {};
    expect(waitingFor(both, state, "a")).toBe("bill");
    state = approve(state, "a", "bill");
    expect(waitingFor(both, state, "a")).toBe("payment");
    expect(approvalLabel(both, state, "a")).toBe("Needs payment approval");
    state = approve(state, "a", "payment");
    expect(waitingFor(both, state, "a")).toBeNull();
    expect(approvalLabel(both, state, "a")).toBe("Approved");
  });
  test("only payment approval on", () => {
    expect(waitingFor({ billApproval: false, paymentApproval: true }, {}, "a")).toBe("payment");
  });
  test("counts per step", () => {
    const state = approve({}, "a", "bill");
    expect(pendingCount(both, state, ["a", "b"], "bill")).toBe(1);
    expect(pendingCount(both, state, ["a", "b"], "payment")).toBe(1);
  });
});
