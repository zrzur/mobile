import { pruneChannels } from "../messageCache";

describe("message cache", () => {
  it("keeps the channels opened last", () => {
    const page = { messages: [], users: [] };
    const channels = { a: { at: 1, page }, b: { at: 3, page }, c: { at: 2, page } };
    expect(Object.keys(pruneChannels(channels, 2)).sort()).toEqual(["b", "c"]);
  });
});
