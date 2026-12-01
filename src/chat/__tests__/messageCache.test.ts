import { pageFileName, pruneChannels } from "../messageCache";

describe("message cache", () => {
  it("keeps the channels opened last", () => {
    const page = { messages: [], users: [] };
    const channels = { a: { at: 1, page }, b: { at: 3, page }, c: { at: 2, page } };
    expect(Object.keys(pruneChannels(channels, 2)).sort()).toEqual(["b", "c"]);
  });

  it("keeps the order by time for the index's stamps alone", () => {
    expect(Object.keys(pruneChannels({ a: { at: 5 }, b: { at: 1 } }, 1))).toEqual(["a"]);
  });

  it("names a channel's file after its id, safely", () => {
    expect(pageFileName("01HZX3K9Q2ABCDEF")).toBe("01HZX3K9Q2ABCDEF.json");
    expect(pageFileName("../x")).toBe("___x.json");
  });
});
