import {
  LONG_MESSAGE_FILE_NAME,
  LONG_MESSAGE_FILE_TYPE,
  PASTE_MIN_CHARS,
  canBecomeFile,
  insertedText,
  messageLength,
  pasteBecomesFile,
  pastedLongText,
  textFileSize,
} from "../longMessage/longMessage";

// the web's tests (composition/longMessage.test.ts), and how a paste is known on a phone

const rules = {
  maxLength: 2000,
  canUpload: true,
  maxFileSize: 20_000_000,
  filesInDraft: 0,
  maxFiles: 5,
};

describe("message length, counted as the server counts", () => {
  it("counts Arabic letters once each", () => {
    expect(messageLength("مرحبا")).toBe(5);
  });

  it("counts an emoji outside the basic plane once, not twice", () => {
    expect("😀".length).toBe(2);
    expect(messageLength("😀")).toBe(1);
    expect(messageLength("a😀b")).toBe(3);
  });

  it("counts joined emoji as their characters, as Rust chars() does", () => {
    expect(messageLength("👨‍👩‍👧")).toBe(5);
    expect(messageLength("🇸🇾")).toBe(2);
  });

  it("counts a lone half of a pair as one character", () => {
    expect(messageLength("\ud83d")).toBe(1);
    expect(messageLength("\ude00x")).toBe(2);
  });
});

describe("pasted text that becomes message.txt", () => {
  it("is pasted as text exactly at the limit", () => {
    expect(pasteBecomesFile("a".repeat(2000), "", "", rules)).toBe(false);
  });

  it("becomes a file one character over the limit", () => {
    expect(pasteBecomesFile("a".repeat(2001), "", "", rules)).toBe(true);
  });

  it("counts emoji as the server does: 2000 emoji fit", () => {
    expect(pasteBecomesFile("😀".repeat(2000), "", "", rules)).toBe(false);
    expect(pasteBecomesFile("😀".repeat(2001), "", "", rules)).toBe(true);
  });

  it("judges a paste in the middle on the whole message", () => {
    const before = "س".repeat(1000);
    const after = "ص".repeat(500);
    expect(pasteBecomesFile("ع".repeat(500), before, after, rules)).toBe(false);
    expect(pasteBecomesFile("ع".repeat(501), before, after, rules)).toBe(true);
  });

  it("ignores spaces the box trims before sending", () => {
    expect(pasteBecomesFile(`  ${"a".repeat(2000)}\n\n`, "", "", rules)).toBe(false);
  });

  it("follows the person's own limit (Plus: 4000)", () => {
    const plus = { ...rules, maxLength: 4000 };
    expect(pasteBecomesFile("a".repeat(3000), "", "", plus)).toBe(false);
    expect(pasteBecomesFile("a".repeat(4001), "", "", plus)).toBe(true);
  });

  it("stays text where files can't be sent", () => {
    expect(pasteBecomesFile("a".repeat(5000), "", "", { ...rules, canUpload: false })).toBe(false);
  });

  it("stays text when the draft already holds the most files", () => {
    expect(pasteBecomesFile("a".repeat(5000), "", "", { ...rules, filesInDraft: 5 })).toBe(false);
  });

  it("stays text when the file would be over the size limit", () => {
    expect(pasteBecomesFile("a".repeat(2500), "", "", { ...rules, maxFileSize: 1000 })).toBe(false);
  });
});

describe("the whole message as a file", () => {
  it("needs some text", () => {
    expect(canBecomeFile("   ", rules)).toBe(false);
    expect(canBecomeFile("hello", rules)).toBe(true);
  });

  it("measures the file in UTF-8 bytes (Arabic letters are two)", () => {
    expect(textFileSize("abc")).toBe(3);
    expect(textFileSize("مرحبا")).toBe(10);
    expect(textFileSize("😀")).toBe(4);
    expect(canBecomeFile("م".repeat(600), { ...rules, maxFileSize: 1000 })).toBe(false);
  });

  it("measures as the file is written", () => {
    const text = "سطر أول\nsecond line 😀 ✓\n";
    expect(textFileSize(text)).toBe(Buffer.byteLength(text, "utf8"));
    // a lone half of a pair is written as U+FFFD
    expect(textFileSize("a\ud83d")).toBe(4);
  });

  it("is a plain text file named message.txt", () => {
    expect(LONG_MESSAGE_FILE_NAME).toBe("message.txt");
    expect(LONG_MESSAGE_FILE_TYPE).toBe("text/plain");
  });
});

describe("a paste on a phone, known by the jump in the box's text", () => {
  it("finds what one change put in, around the caret", () => {
    expect(insertedText("hello world", "hello big world")).toEqual({ before: "hello ", inserted: "big ", after: "world" });
    expect(insertedText("", "abc")).toEqual({ before: "", inserted: "abc", after: "" });
    // a selection replaced
    expect(insertedText("one two three", "one 2 three")).toEqual({ before: "one ", inserted: "2", after: " three" });
  });

  it("always gives back the new text in its three parts", () => {
    const cases: [string, string][] = [
      ["aaaa", "aaaaaa"],
      ["ab", "abab"],
      ["😀😀", "😀😁😀"],
      ["مرحبا", "مرحبا بك"],
    ];
    for (const [a, b] of cases) {
      const c = insertedText(a, b);
      expect(c.before + c.inserted + c.after).toBe(b);
    }
  });

  it("never splits an emoji between what stayed and what came in", () => {
    // 😀 and 😁 share their first half
    const c = insertedText("x", "x😁");
    expect(c.inserted).toBe("😁");
    const d = insertedText("😀y", "😁😀y");
    expect(d.inserted).toBe("😁");
  });

  it("takes a big paste over the limit; the box keeps its own text", () => {
    const box = "my note: ";
    const paste = "a".repeat(2500);
    const change = pastedLongText(box, box + paste, rules);
    expect(change).toEqual({ before: box, inserted: paste, after: "" });
  });

  it("leaves typing, a suggested word and a small paste in the box", () => {
    const full = "a".repeat(1999);
    expect(pastedLongText(full, full + "b", rules)).toBeUndefined();
    expect(pastedLongText(full, full + " wonderful", rules)).toBeUndefined();
    expect(pastedLongText(full, full + "x".repeat(PASTE_MIN_CHARS - 1), rules)).toBeUndefined();
    expect(pastedLongText(full, full + "x".repeat(PASTE_MIN_CHARS), rules)).toBeDefined();
  });

  it("leaves a big paste that fits in the box, and deleting", () => {
    expect(pastedLongText("", "a".repeat(2000), rules)).toBeUndefined();
    expect(pastedLongText("a".repeat(3000), "a".repeat(10), rules)).toBeUndefined();
  });

  it("keeps the paste as text where it can't become a file", () => {
    expect(pastedLongText("", "a".repeat(3000), { ...rules, canUpload: false })).toBeUndefined();
  });
});
