import { customStatusPatch, statusEmojiOf, statusExpiresAt } from "../statusPatch";

const now = new Date(2026, 11, 2, 10, 0, 0);

describe("customStatusPatch", () => {
  it("clears when there is no text and no emoji", () => {
    expect(customStatusPatch("  ")).toEqual({ remove: ["StatusText"] });
  });

  it("sets text and emoji, replacing the old status", () => {
    expect(customStatusPatch(" hi ", { emoji: "🎉", now })).toEqual({ status: { text: "hi", emoji: "🎉" }, remove: ["StatusText"] });
  });

  it("an emoji alone is a status", () => {
    expect(customStatusPatch("", { emoji: "🎉", now }).status).toEqual({ emoji: "🎉" });
  });

  it("adds the expiry of the choice", () => {
    expect(customStatusPatch("x", { expiry: "1h", now }).status?.expires_at).toBe(new Date(2026, 11, 2, 11, 0, 0).toISOString());
  });

  it("keeps an expiry still ahead, drops one that passed", () => {
    const ahead = new Date(2026, 11, 2, 12).toISOString();
    expect(customStatusPatch("x", { keepExpiresAt: ahead, now }).status?.expires_at).toBe(ahead);
    const past = new Date(2026, 11, 2, 9).toISOString();
    expect(customStatusPatch("x", { keepExpiresAt: past, now }).status?.expires_at).toBeUndefined();
  });
});

describe("statusExpiresAt", () => {
  it("today is the next midnight", () => {
    expect(statusExpiresAt("today", now)).toBe(new Date(2026, 11, 3, 0, 0, 0).toISOString());
  });
  it("never has no time", () => {
    expect(statusExpiresAt("never", now)).toBeUndefined();
  });
});

describe("statusEmojiOf", () => {
  it("takes a custom emoji's id and a plain emoji without marks", () => {
    expect(statusEmojiOf({ kind: "custom", id: "01J0000000000000000000000A" })).toBe("01J0000000000000000000000A");
    expect(statusEmojiOf({ kind: "unicode", text: "‌🇦" })).toBe("🇦");
  });
});
