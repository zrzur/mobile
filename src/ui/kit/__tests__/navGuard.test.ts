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

describe("chatPageOf", () => {
  const { chatPageOf } = jest.requireActual("../navRepeat") as typeof import("../navRepeat");
  const id = "01KQ6XZ2G0A5B8C3D4E5F6G7H8";
  it("reads a chat page at its newest messages", () => {
    expect(chatPageOf({ pathname: "/channel/[id]", params: { id } })).toBe(id);
    expect(chatPageOf(`/channel/${id}`)).toBe(id);
  });
  it("leaves jumps and other pages alone", () => {
    expect(chatPageOf({ pathname: "/channel/[id]", params: { id, message: id } })).toBeUndefined();
    expect(chatPageOf({ pathname: "/voice/[id]", params: { id } })).toBeUndefined();
    expect(chatPageOf("/server/abc")).toBeUndefined();
  });
});
