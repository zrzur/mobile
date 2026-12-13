import { matchStickers } from "../stickers";

const list = [
  { _id: "a", name: "Happy bird", emoji: "😀" },
  { _id: "b", name: "Sad cat", description: "a crying cat" },
  { _id: "c", name: "زرزور", emoji: "🐦" },
];

describe("matchStickers", () => {
  it("keeps every sticker without a filter, in order", () => {
    expect(matchStickers(list, "  ").map((s) => s._id)).toEqual(["a", "b", "c"]);
  });
  it("matches every word in the name, description or emoji, any case", () => {
    expect(matchStickers(list, "BIRD").map((s) => s._id)).toEqual(["a"]);
    expect(matchStickers(list, "cat crying").map((s) => s._id)).toEqual(["b"]);
    expect(matchStickers(list, "🐦").map((s) => s._id)).toEqual(["c"]);
    expect(matchStickers(list, "زرزور").map((s) => s._id)).toEqual(["c"]);
    expect(matchStickers(list, "bird cat")).toEqual([]);
  });
});
