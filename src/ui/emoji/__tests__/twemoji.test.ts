import { emojiCategories } from "../data";
import { readEmojiStyle } from "../emojiStyle";
import { countOnlyEmoji, dropPackMarks, flagAssetKey, splitEmoji, toCodepoint, twemojiKey, unicodeEmojiUrl } from "../twemoji";

describe("twemoji", () => {
  it("names files by code point, with or without fe0f as Twemoji has them", () => {
    expect(toCodepoint("😀")).toBe("1f600");
    expect(twemojiKey("😀")).toBe("1f600");
    // ❤️ is 2764 fe0f; the file is 2764
    expect(twemojiKey("❤️")).toBe("2764");
    expect(twemojiKey("👋🏽")).toBe("1f44b-1f3fd");
    // joined sequences keep fe0f
    expect(twemojiKey("🏳️‍🌈")).toBe("1f3f3-fe0f-200d-1f308");
    expect(twemojiKey("😀")).toBe("1f600");
    expect(twemojiKey("a")).toBeUndefined();
  });

  it("serves the web's flags and pictures in Twemoji only", () => {
    expect(flagAssetKey("🇻🇳")).toBe("1f1fb-1f1f3");
    expect(flagAssetKey("🇸🇾")).toBe("1f1f8-1f1fe");
    expect(flagAssetKey("‌🇦")).toBeUndefined();
    expect(unicodeEmojiUrl("twemoji", "🇻🇳")).toBe("https://app.zrzur.com/emoji/flags-twemoji-14.0.2/1f1fb-1f1f3.svg?v=20261024");
    expect(unicodeEmojiUrl("twemoji", "😀")).toBe("https://app.zrzur.com/emoji/twemoji-14.0.2/1f600.svg");
    expect(unicodeEmojiUrl("system", "😀")).toBe("");
    expect(unicodeEmojiUrl("twemoji", "hello")).toBe("");
  });

  it("finds emoji in text and drops the old style marks", () => {
    expect(splitEmoji("hi 😀!")).toEqual([
      { t: "text", v: "hi " },
      { t: "emoji", v: "😀" },
      { t: "text", v: "!" },
    ]);
    expect(splitEmoji("👍🏽 ok")).toEqual([
      { t: "emoji", v: "👍🏽" },
      { t: "text", v: " ok" },
    ]);
    expect(splitEmoji("👨‍👩‍👧 🇻🇳 1️⃣").filter((p) => p.t === "emoji").map((p) => p.v)).toEqual(["👨‍👩‍👧", "🇻🇳", "1️⃣"]);
    // text signs and digits stay text
    expect(splitEmoji("© 2026 #1")).toEqual([{ t: "text", v: "© 2026 #1" }]);
    expect(dropPackMarks("ab")).toBe("ab");
  });

  it("counts a message of emoji only", () => {
    expect(countOnlyEmoji("😀")).toBe(1);
    expect(countOnlyEmoji("😀 🎉\n❤️")).toBe(3);
    expect(countOnlyEmoji("😀 hi")).toBe(-1);
    expect(countOnlyEmoji("123")).toBe(-1);
  });

  it("has a Twemoji picture for nearly every emoji the picker offers", () => {
    const all = emojiCategories().flatMap((c) => c.emoji);
    const missing = all.filter((d) => !unicodeEmojiUrl("twemoji", d.emoji));
    expect(missing.length / all.length).toBeLessThan(0.05);
  });

  it("reads a saved style, the retired ones become the device's", () => {
    expect(readEmojiStyle("twemoji")).toBe("twemoji");
    expect(readEmojiStyle("fluent-3d")).toBe("system");
    expect(readEmojiStyle(null)).toBe("system");
  });
});
