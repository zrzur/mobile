import { isRepeatPush, REPEAT_MS } from "../navRepeat";

describe("pushing the same page twice", () => {
  it("drops a repeat within a second", () => {
    expect(isRepeatPush("/channel/A", 1000 + REPEAT_MS - 1, { key: "/channel/A", at: 1000 })).toBe(true);
  });
  it("lets the same page open again later, and another page at once", () => {
    expect(isRepeatPush("/channel/A", 1000 + REPEAT_MS, { key: "/channel/A", at: 1000 })).toBe(false);
    expect(isRepeatPush("/channel/B", 1001, { key: "/channel/A", at: 1000 })).toBe(false);
    expect(isRepeatPush("/channel/A", 1, undefined)).toBe(false);
  });
});
