import { channelLink, deadChannelNames, previewOf } from "../onJoinText";

describe("welcome message helpers", () => {
  it("links a channel by its id", () => {
    expect(channelLink("01M7JYXKA60NQ6ZWPHH0E6Z0C1")).toBe("<#01M7JYXKA60NQ6ZWPHH0E6Z0C1>");
  });
  it("previews with the reader as the member and the server's name", () => {
    expect(previewOf("Welcome {member} to {server}!", "U1", "Zrzur Lounge")).toBe("Welcome <@U1> to Zrzur Lounge!");
  });
  it("finds channels typed as plain #name text", () => {
    expect(deadChannelNames("Read #rules and <#01M7JYXKA60NQ6ZWPHH0E6Z0C1>", ["rules", "general"])).toEqual(["rules"]);
    expect(deadChannelNames("see a#rules and #unknown", ["rules"])).toEqual([]);
  });
});
