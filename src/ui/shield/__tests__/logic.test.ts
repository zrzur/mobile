import { channelsChanges, cleanMode, isPendingRequest, isUnder18, mediaShield, mediaShieldMode, requestChanges } from "../logic";

describe("Zrzur Shield", () => {
  it("knows who is under 18", () => {
    expect(isUnder18("teen")).toBe(true);
    expect(isUnder18("under_minimum")).toBe(true);
    expect(isUnder18("adult_declared")).toBe(false);
    expect(isUnder18(undefined)).toBe(false);
    expect(isUnder18(null)).toBe(false);
  });

  it("a request waits for its recipient until they are friends", () => {
    const base = { type: "DirectMessage", requestFor: "me", selfId: "me", relationship: "None" };
    expect(isPendingRequest(base)).toBe(true);
    expect(isPendingRequest({ ...base, relationship: "Friend" })).toBe(false);
    expect(isPendingRequest({ ...base, requestFor: "them" })).toBe(false);
    expect(isPendingRequest({ ...base, requestFor: undefined })).toBe(false);
    expect(isPendingRequest({ ...base, type: "Group" })).toBe(false);
  });

  it("under 18 media is always covered; adults choose", () => {
    expect(mediaShieldMode(undefined, true)).toBe("blur");
    expect(mediaShieldMode("off", true)).toBe("blur");
    expect(mediaShieldMode("block", true)).toBe("block");
    expect(mediaShieldMode(undefined, false)).toBe("off");
    expect(mediaShieldMode("blur", false)).toBe("blur");
    expect(cleanMode("nope")).toBeUndefined();
    expect(cleanMode("block")).toBe("block");
  });

  it("covers media only from people who aren't friends, in DMs and groups", () => {
    const base = { mode: "blur" as const, channelType: "DirectMessage", fromSelf: false, fromFriend: false };
    expect(mediaShield(base)).toBe("blur");
    expect(mediaShield({ ...base, channelType: "Group", mode: "block" })).toBe("block");
    expect(mediaShield({ ...base, channelType: "TextChannel" })).toBeUndefined();
    expect(mediaShield({ ...base, fromSelf: true })).toBeUndefined();
    expect(mediaShield({ ...base, fromFriend: true })).toBeUndefined();
    expect(mediaShield({ ...base, mode: "off" })).toBeUndefined();
  });

  it("reads the request marks from the gateway", () => {
    expect(
      requestChanges({
        type: "Ready",
        channels: [
          { _id: "a", channel_type: "DirectMessage", request_for: "me" },
          { _id: "b", channel_type: "DirectMessage" },
          { _id: "c", channel_type: "TextChannel", request_for: "me" },
        ],
      }),
    ).toEqual([
      { id: "a", requestFor: "me", spam: false },
      { id: "b", requestFor: null, spam: false },
    ]);
    expect(requestChanges({ type: "ChannelCreate", _id: "d", channel_type: "DirectMessage", request_for: "me" })).toEqual([{ id: "d", requestFor: "me", spam: false }]);
    expect(requestChanges({ type: "ChannelUpdate", id: "d", data: {}, clear: ["RequestFor"] })).toEqual([{ id: "d", requestFor: null, spam: false }]);
    expect(requestChanges({ type: "ChannelUpdate", id: "d", data: { name: "x" } })).toEqual([]);
    expect(requestChanges({ type: "ChannelDelete", id: "d" })).toEqual([{ id: "d", requestFor: null, spam: false }]);
    expect(requestChanges({ type: "Bulk", v: [{ type: "ChannelDelete", id: "e" }] })).toEqual([{ id: "e", requestFor: null, spam: false }]);
    expect(requestChanges({ type: "Message" })).toEqual([]);
    expect(requestChanges(null)).toEqual([]);
    expect(channelsChanges([{ _id: "f", channel_type: "DirectMessage", request_for: "me" }])).toEqual([{ id: "f", requestFor: "me", spam: false }]);
  });

  it("reads the Spam folder mark (proposal 0026)", () => {
    // a request from a mass sender waits in the Spam folder
    expect(channelsChanges([{ _id: "s", channel_type: "DirectMessage", request_for: "me", request_spam: true }])).toEqual([{ id: "s", requestFor: "me", spam: true }]);
    // no request, no folder, whatever the mark says
    expect(channelsChanges([{ _id: "t", channel_type: "DirectMessage", request_spam: true }])).toEqual([{ id: "t", requestFor: null, spam: false }]);
    // it leaves the folder, still a request
    expect(requestChanges({ type: "ChannelUpdate", id: "s", data: {}, clear: ["RequestSpam"] })).toEqual([{ id: "s", spam: false }]);
    // marked later
    expect(requestChanges({ type: "ChannelUpdate", id: "s", data: { request_spam: true } })).toEqual([{ id: "s", spam: true }]);
    expect(requestChanges({ type: "ChannelUpdate", id: "s", data: { request_for: "me", request_spam: true } })).toEqual([{ id: "s", requestFor: "me", spam: true }]);
  });
});
