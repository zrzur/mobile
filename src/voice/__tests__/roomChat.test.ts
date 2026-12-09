import { isChatCandidate, roomChat, type ChatChannel } from "../roomChat";

const channel = (id: string, extra: Partial<ChatChannel> & { visible?: boolean } = {}): ChatChannel => {
  const { visible = true, ...rest } = extra;
  return { id, type: "TextChannel", serverId: "s1", isVoice: false, isThread: false, isForum: false, havePermission: () => visible, ...rest };
};

const room = channel("room", { isVoice: true });
const general = channel("general");
const secret = channel("secret", { visible: false });
const otherServer = channel("far", { serverId: "s2" });
const thread = channel("thread", { isThread: true });
const lookup = (id: string) => [general, secret, otherServer, thread].find((c) => c.id === id);

describe("voice room chat (web roomChat)", () => {
  it("shows the room's own messages without a link", () => {
    expect(roomChat(room, undefined, lookup)).toEqual({ channelId: "room", linked: false, fallback: false });
  });

  it("shows the linked text channel", () => {
    expect(roomChat(room, "general", lookup)).toEqual({ channelId: "general", linked: true, fallback: false });
  });

  it("falls back to the room's own messages, with a note, when the link can't be followed", () => {
    for (const id of ["secret", "far", "thread", "gone"]) {
      expect(roomChat(room, id, lookup)).toEqual({ channelId: "room", linked: false, fallback: true });
    }
  });

  it("never takes a voice room, a forum or the room itself", () => {
    expect(isChatCandidate(room, channel("v", { isVoice: true }))).toBe(false);
    expect(isChatCandidate(room, channel("f", { isForum: true }))).toBe(false);
    expect(isChatCandidate(room, room)).toBe(false);
    expect(isChatCandidate(room, general)).toBe(true);
  });
});
