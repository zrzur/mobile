import { splitShield } from "../logic";

describe("splitShield", () => {
  it("keeps requests and spam out of the conversations, in list order", () => {
    const out = splitShield(["a", "r1", "b", "s1", "r2"], new Set(["r1", "r2", "s1"]), new Set(["s1"]));
    expect(out).toEqual({ shown: ["a", "b"], requestIds: ["r1", "r2"], spamIds: ["s1"] });
  });
  it("spam marks only count for a waiting request", () => {
    expect(splitShield(["a"], new Set(), new Set(["a"]))).toEqual({ shown: ["a"], requestIds: [], spamIds: [] });
  });
});
