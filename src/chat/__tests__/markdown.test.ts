import { isEmojiOnly, parseInline, parseMessage } from "../markdown";

const ID = "01HZX5Q6W8K3M2N4P5R6S7T8V9";

describe("message text", () => {
  it("keeps plain text as it is", () => {
    expect(parseInline("hello there")).toEqual([{ t: "text", v: "hello there" }]);
  });

  it("reads bold, italic, underline, strike, spoiler and code", () => {
    expect(parseInline("**b** *i* __u__ ~~s~~ ||x|| `c`")).toEqual([
      { t: "bold", c: [{ t: "text", v: "b" }] },
      { t: "text", v: " " },
      { t: "italic", c: [{ t: "text", v: "i" }] },
      { t: "text", v: " " },
      { t: "underline", c: [{ t: "text", v: "u" }] },
      { t: "text", v: " " },
      { t: "strike", c: [{ t: "text", v: "s" }] },
      { t: "text", v: " " },
      { t: "spoiler", c: [{ t: "text", v: "x" }] },
      { t: "text", v: " " },
      { t: "code", v: "c" },
    ]);
  });

  it("does not format inside code or across spaces", () => {
    expect(parseInline("`**not bold**`")).toEqual([{ t: "code", v: "**not bold**" }]);
    expect(parseInline("2 * 3 * 4")).toEqual([{ t: "text", v: "2 * 3 * 4" }]);
    expect(parseInline("snake_case_name")).toEqual([{ t: "text", v: "snake_case_name" }]);
  });

  it("finds mentions, channels, roles and custom emoji", () => {
    expect(parseInline(`hi <@${ID}> in <#${ID}> <@&${ID}> :${ID}:`)).toEqual([
      { t: "text", v: "hi " },
      { t: "user", id: ID },
      { t: "text", v: " in " },
      { t: "channel", id: ID },
      { t: "text", v: " " },
      { t: "role", id: ID },
      { t: "text", v: " " },
      { t: "emoji", id: ID },
    ]);
  });

  it("finds links, with and without a label, without the full stop after them", () => {
    expect(parseInline("see https://zrzur.com/guide.")).toEqual([
      { t: "text", v: "see " },
      { t: "link", url: "https://zrzur.com/guide" },
      { t: "text", v: "." },
    ]);
    expect(parseInline("[Guide](https://zrzur.com/guide)")).toEqual([
      { t: "link", url: "https://zrzur.com/guide", label: "Guide" },
    ]);
  });

  it("keeps escaped marks as text", () => {
    expect(parseInline("\\*not italic\\*")).toEqual([{ t: "text", v: "*not italic*" }]);
  });

  it("splits code blocks and quotes from paragraphs", () => {
    expect(parseMessage("look:\n```js\nconst a = 1;\n```\n> quoted\nafter")).toEqual([
      { t: "para", c: [{ t: "text", v: "look:" }] },
      { t: "codeblock", lang: "js", v: "const a = 1;" },
      { t: "quote", c: [{ t: "text", v: "quoted" }] },
      { t: "para", c: [{ t: "text", v: "after" }] },
    ]);
  });

  it("works in Arabic", () => {
    expect(parseInline("مرحبًا **يا** صديقي")).toEqual([
      { t: "text", v: "مرحبًا " },
      { t: "bold", c: [{ t: "text", v: "يا" }] },
      { t: "text", v: " صديقي" },
    ]);
  });

  it("knows a message of only emoji", () => {
    expect(isEmojiOnly(parseMessage("😀🎉"))).toBe(true);
    expect(isEmojiOnly(parseMessage(`:${ID}: :${ID}:`))).toBe(true);
    expect(isEmojiOnly(parseMessage("hi 😀"))).toBe(false);
  });
});

describe("Discord-style formatting (web 7ec23042)", () => {
  it("reads headings, and keeps # without a space as text", () => {
    expect(parseMessage("# Big\n## Middle\n### Small\n#hashtag")).toEqual([
      { t: "heading", level: 1, c: [{ t: "text", v: "Big" }] },
      { t: "heading", level: 2, c: [{ t: "text", v: "Middle" }] },
      { t: "heading", level: 3, c: [{ t: "text", v: "Small" }] },
      { t: "para", c: [{ t: "text", v: "#hashtag" }] },
    ]);
  });

  it("reads -# small text, lines next to each other in one block", () => {
    expect(parseMessage("hello\n-# one\n-# two\nafter")).toEqual([
      { t: "para", c: [{ t: "text", v: "hello" }] },
      { t: "subtext", c: [{ t: "text", v: "one\ntwo" }] },
      { t: "para", c: [{ t: "text", v: "after" }] },
    ]);
  });

  it("reads bulleted and numbered lists, nested by two spaces", () => {
    expect(parseMessage("- a\n  * b\n- c")).toEqual([
      { t: "item", ordered: false, depth: 0, c: [{ t: "text", v: "a" }] },
      { t: "item", ordered: false, depth: 1, c: [{ t: "text", v: "b" }] },
      { t: "item", ordered: false, depth: 0, c: [{ t: "text", v: "c" }] },
    ]);
    // numbers count on from the first, whatever the others say
    expect(parseMessage("3. x\n1. y")).toEqual([
      { t: "item", ordered: true, n: 3, depth: 0, c: [{ t: "text", v: "x" }] },
      { t: "item", ordered: true, n: 4, depth: 0, c: [{ t: "text", v: "y" }] },
    ]);
  });

  it("keeps a line under an item in it, and + and -word as text", () => {
    expect(parseMessage("- a\nmore\n\n+ plus\n-dash")).toEqual([
      { t: "item", ordered: false, depth: 0, c: [{ t: "text", v: "a\nmore" }] },
      { t: "para", c: [{ t: "text", v: "\n+ plus\n-dash" }] },
    ]);
  });

  it("joins quote lines, and >>> quotes the rest of the message", () => {
    expect(parseMessage("> a\n> b\nc")).toEqual([
      { t: "quote", c: [{ t: "text", v: "a\nb" }] },
      { t: "para", c: [{ t: "text", v: "c" }] },
    ]);
    expect(parseMessage("before\n>>> one\ntwo\n# not a heading")).toEqual([
      { t: "para", c: [{ t: "text", v: "before" }] },
      { t: "quote", c: [{ t: "text", v: "one\ntwo\n# not a heading" }] },
    ]);
  });

  it("reads @everyone, @here and the older @online as mentions", () => {
    expect(parseInline("@everyone and @here or @online")).toEqual([
      { t: "everyone" },
      { t: "text", v: " and " },
      { t: "here" },
      { t: "text", v: " or " },
      { t: "here" },
    ]);
    expect(parseInline("\\@everyone")).toEqual([{ t: "text", v: "@everyone" }]);
  });

  it("reads role mentions as the web writes them", () => {
    expect(parseInline(`<%${ID}>`)).toEqual([{ t: "role", id: ID }]);
  });

  it("reads command mentions with sub-commands", () => {
    expect(parseInline(`use </ban user:${ID}>`)).toEqual([
      { t: "text", v: "use " },
      { t: "command", name: "ban user", id: ID },
    ]);
  });

  it("reads timestamps in every style, and leaves a moment that cannot be as text", () => {
    expect(parseInline("<t:1618953630:R> <t:1618953630> <t:1618953630:x>")).toEqual([
      { t: "time", seconds: 1618953630, format: "R" },
      { t: "text", v: " " },
      { t: "time", seconds: 1618953630, format: "f" },
      { t: "text", v: " " },
      { t: "time", seconds: 1618953630, format: "f" },
    ]);
    expect(parseInline("<t:99999999999999999>")).toEqual([{ t: "text", v: "<t:99999999999999999>" }]);
  });

  it("reads links in <>", () => {
    expect(parseInline("<https://zrzur.com/a>")).toEqual([{ t: "link", url: "https://zrzur.com/a" }]);
  });

  it("reads tables", () => {
    expect(parseMessage("| a | b |\n|:--|--:|\n| 1 | 2 |")).toEqual([
      {
        t: "table",
        head: [[{ t: "text", v: "a" }], [{ t: "text", v: "b" }]],
        rows: [[[{ t: "text", v: "1" }], [{ t: "text", v: "2" }]]],
        align: ["start", "end"],
        c: [
          { t: "text", v: "a" },
          { t: "text", v: " " },
          { t: "text", v: "b" },
          { t: "text", v: "1" },
          { t: "text", v: " " },
          { t: "text", v: "2" },
        ],
      },
    ]);
  });

  it("does not read formatting inside code blocks", () => {
    expect(parseMessage("```\n# x\n- y\n```")).toEqual([{ t: "codeblock", v: "# x\n- y" }]);
  });
});
