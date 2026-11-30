import { newestActivity, postUnread, type PostRead } from "../unreadRules";

const post = (over: Partial<PostRead> = {}): PostRead => ({ id: "01B", lastMessageId: "01D", archived: false, mentions: 0, ownLastMessage: false, muted: false, ...over });

describe("forum unread rules", () => {
  it("a post is new past the reader's mark, or the forum's for one never opened", () => {
    expect(postUnread(post({ readUpTo: "01C" }), undefined)).toBe(true);
    expect(postUnread(post({ readUpTo: "01D" }), undefined)).toBe(false);
    expect(postUnread(post(), "01E")).toBe(false);
    expect(postUnread(post(), "01A")).toBe(true);
  });
  it("mentions always count; muted, archived and own last messages don't", () => {
    expect(postUnread(post({ muted: true, mentions: 2 }), "01Z")).toBe(true);
    expect(postUnread(post({ muted: true }), "01A")).toBe(false);
    expect(postUnread(post({ archived: true }), "01A")).toBe(false);
    expect(postUnread(post({ ownLastMessage: true }), "01A")).toBe(false);
  });
  it("finds the newest activity", () => {
    expect(newestActivity([{ id: "01B", lastMessageId: "01D" }, { id: "01E" }])).toBe("01E");
    expect(newestActivity([])).toBeUndefined();
  });
});
