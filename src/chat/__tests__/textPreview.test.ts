import { PREVIEW_LINES, PREVIEW_MAX_CHARS, decodeText, isTextAttachment, isWebPageAnswer, previewText, textFileUrl } from "../longMessage/textPreview";

// the web's tests (elements/textPreview.test.ts)

describe("where the text is read from", () => {
  it("asks for the file by name, skipping the redirect", () => {
    expect(textFileUrl("https://cdn.test/attachments/abc/original", "message.txt")).toBe("https://cdn.test/attachments/abc/message.txt");
    expect(textFileUrl("/zcdn/attachments/abc/original", "ملف #1.txt")).toBe("/zcdn/attachments/abc/%D9%85%D9%84%D9%81%20%231.txt");
  });

  it("keeps the address when the name is unknown", () => {
    expect(textFileUrl("https://cdn.test/attachments/abc/original")).toBe("https://cdn.test/attachments/abc/original");
  });

  it("never shows a web page as the text", () => {
    expect(isWebPageAnswer("text/html; charset=utf-8", "message.txt")).toBe(true);
    expect(isWebPageAnswer("text/plain", "message.txt")).toBe(false);
    expect(isWebPageAnswer(null, "message.txt")).toBe(false);
    expect(isWebPageAnswer("text/html", "page.html")).toBe(false);
  });
});

describe("which attachments show as text", () => {
  it("shows files the file server marks as Text", () => {
    expect(isTextAttachment({ metadata: { type: "Text" } })).toBe(true);
  });

  it("shows a text/plain file a bot or another app sent as a File", () => {
    expect(isTextAttachment({ metadata: { type: "File" }, contentType: "text/plain; charset=utf-8", filename: "log" })).toBe(true);
    expect(isTextAttachment({ metadata: { type: "File" }, contentType: "application/octet-stream", filename: "Message.TXT" })).toBe(true);
  });

  it("does not show other files, whatever their name", () => {
    expect(isTextAttachment({ metadata: { type: "File" }, contentType: "application/zip", filename: "notes.txt" })).toBe(false);
    expect(isTextAttachment({ metadata: { type: "File" }, contentType: "application/pdf", filename: "a.pdf" })).toBe(false);
    expect(isTextAttachment({ metadata: { type: "Image" }, filename: "a.txt" })).toBe(false);
  });
});

describe("reading a text file", () => {
  const utf8 = (text: string) => new Uint8Array(Buffer.from(text, "utf8"));

  it("reads UTF-8 Arabic and emoji", () => {
    expect(decodeText(utf8("مرحبا 😀"))).toBe("مرحبا 😀");
  });

  it("drops a UTF-8 byte order mark", () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe("a");
  });

  it("reads UTF-16 with a byte order mark (Windows Notepad)", () => {
    const le = new Uint8Array([0xff, 0xfe, 0x45, 0x06, 0x61, 0x00]);
    expect(decodeText(le)).toBe("مa");
    const be = new Uint8Array([0xfe, 0xff, 0x06, 0x45, 0x00, 0x61]);
    expect(decodeText(be.buffer)).toBe("مa");
    // an emoji is two UTF-16 units
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x3d, 0xd8, 0x00, 0xde]))).toBe("😀");
  });

  it("shows broken bytes as � instead of failing", () => {
    expect(decodeText(new Uint8Array([0x61, 0xff, 0x62]))).toBe("a�b");
  });

  it("shows broken sequences as TextDecoder does", () => {
    // a cut 3-byte letter: one �, then the next letter
    expect(decodeText(new Uint8Array([0xe2, 0x82, 0x61]))).toBe("�a");
    // an encoded surrogate is not text
    expect(decodeText(new Uint8Array([0xed, 0xa0, 0x80]))).toBe("���");
    // an overlong form
    expect(decodeText(new Uint8Array([0xc0, 0xaf]))).toBe("��");
    // cut at the end
    expect(decodeText(new Uint8Array([0x61, 0xf0, 0x9f, 0x98]))).toBe("a�");
  });

  it("reads a long text in one piece", () => {
    const text = "سطر 😀\n".repeat(5000);
    expect(decodeText(utf8(text))).toBe(text);
  });
});

describe("the preview of a text", () => {
  it("shows a short text whole, without unfolding", () => {
    const preview = previewText("one\ntwo\n");
    expect(preview.head).toBe("one\ntwo");
    expect(preview.lines).toBe(2);
    expect(preview.foldable).toBe(false);
    expect(preview.cut).toBe(false);
  });

  it("folds to the first lines", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `سطر ${i + 1}`);
    const preview = previewText(lines.join("\r\n"));
    expect(preview.head.split("\n")).toEqual(lines.slice(0, PREVIEW_LINES));
    expect(preview.full).toBe(lines.join("\n"));
    expect(preview.lines).toBe(20);
    expect(preview.foldable).toBe(true);
  });

  it("folds one very long line too (it wraps)", () => {
    const preview = previewText("a".repeat(3000));
    expect(preview.lines).toBe(1);
    expect(preview.foldable).toBe(true);
  });

  it("cuts a huge text without splitting an emoji", () => {
    const text = "a".repeat(PREVIEW_MAX_CHARS - 1) + "😀" + "b".repeat(10);
    const preview = previewText(text);
    expect(preview.cut).toBe(true);
    expect(preview.full.length).toBe(PREVIEW_MAX_CHARS - 1);
    expect(preview.full.endsWith("a")).toBe(true);
  });
});
