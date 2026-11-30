import { ansiRuns } from "../format/ansi";
import { applyBuiltin, builtinCommand, builtinMatches } from "../format/builtinCommands";
import { highlight, knowsLanguage } from "../format/highlight";
import { formatTimestamp, relativeMoment, timestampFormat, timestampSeconds } from "../format/timestamps";

describe("built-in commands (web builtinCommands.test.ts)", () => {
  it("adds the faces after the text, escaped for Markdown", () => {
    expect(applyBuiltin("/shrug")).toBe("¯\\\\\\_(ツ)\\_/¯");
    expect(applyBuiltin("/shrug why")).toBe("why ¯\\\\\\_(ツ)\\_/¯");
    expect(applyBuiltin("/tableflip")).toBe("(╯°□°)╯︵ ┻━┻");
    expect(applyBuiltin("/unflip ok")).toBe("ok ┬─┬ノ( º \\_ ºノ)");
  });

  it("writes /me in italics and /spoiler hidden, and sends nothing without text", () => {
    expect(applyBuiltin("/me waves")).toBe("_waves_");
    expect(applyBuiltin("/spoiler the end")).toBe("||the end||");
    expect(applyBuiltin("/me")).toBe("");
    expect(applyBuiltin("/me   ")).toBe("");
  });

  it("leaves other text alone", () => {
    expect(applyBuiltin("hello")).toBeUndefined();
    expect(applyBuiltin("/shrugs")).toBeUndefined();
    expect(builtinCommand("/ban someone")).toBeUndefined();
  });

  it("lists the commands that start with the typed word", () => {
    expect(builtinMatches("").map((c) => c.name)).toEqual(["shrug", "tableflip", "unflip", "me", "spoiler"]);
    expect(builtinMatches("S").map((c) => c.name)).toEqual(["shrug", "spoiler"]);
  });
});

describe("timestamps", () => {
  it("knows real moments and the format letters", () => {
    expect(timestampSeconds("1618953630")).toBe(1618953630);
    expect(timestampSeconds("99999999999999999")).toBeUndefined();
    expect(timestampFormat("R")).toBe("R");
    expect(timestampFormat("x")).toBe("f");
    expect(timestampFormat(undefined)).toBe("f");
  });

  it("writes each style in the reader's language", () => {
    const at = Date.UTC(2021, 3, 20, 16, 20, 30) / 1000;
    const local = new Date(at * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${pad(local.getDate())}/${pad(local.getMonth() + 1)}/${local.getFullYear()}`;
    const time = `${pad(local.getHours())}:${pad(local.getMinutes())}`;
    expect(formatTimestamp(at, "d", "en")).toBe(day);
    expect(formatTimestamp(at, "t", "en")).toBe(time);
    expect(formatTimestamp(at, "T", "en")).toBe(`${time}:30`);
    expect(formatTimestamp(at, "s", "en")).toBe(`${day} ${time}`);
    expect(formatTimestamp(at, "S", "en")).toBe(`${day} ${time}:30`);
    expect(formatTimestamp(at, "D", "en")).toContain("2021");
    expect(formatTimestamp(at, "F", "de")).toMatch(/2021/);
  });

  it("says how long ago or how far ahead, in dayjs's steps", () => {
    const now = Date.UTC(2026, 0, 10);
    expect(relativeMoment(now - 3 * 3_600_000, now, "en")).toBe("3 hours ago");
    expect(relativeMoment(now + 2 * 86_400_000, now, "en")).toBe("in 2 days");
    expect(relativeMoment(now - 50 * 60_000, now, "en")).toBe("1 hour ago");
  });
});

describe("coloured code blocks", () => {
  it("cuts ANSI text into coloured runs", () => {
    expect(ansiRuns("\u001b[1;31mred\u001b[0m plain \\u001b[44mblue")).toEqual([
      { text: "red", bold: true, fg: 31 },
      { text: " plain " },
      { text: "blue", bg: 44 },
    ]);
  });

  it("colours the common languages and leaves others plain", () => {
    expect(knowsLanguage("js")).toBe(true);
    expect(knowsLanguage("brainfuck")).toBe(false);
    expect(highlight("x", undefined)).toBeUndefined();
    expect(highlight('const a = "b"; // c\nfoo(1)', "js")).toEqual([
      { v: "const", k: "keyword" },
      { v: " a = " },
      { v: '"b"', k: "string" },
      { v: "; " },
      { v: "// c", k: "comment" },
      { v: "\n" },
      { v: "foo", k: "title" },
      { v: "(" },
      { v: "1", k: "number" },
      { v: ")" },
    ]);
  });

  it("knows Python strings, keys in JSON and diff lines", () => {
    expect(highlight('def f():\n    """doc"""', "py")).toEqual([
      { v: "def", k: "keyword" },
      { v: " " },
      { v: "f", k: "title" },
      { v: "():\n    " },
      { v: '"""doc"""', k: "string" },
    ]);
    expect(highlight('{"a": true}', "json")).toEqual([{ v: "{" }, { v: '"a"', k: "attr" }, { v: ": " }, { v: "true", k: "literal" }, { v: "}" }]);
    expect(highlight("+new\n-old", "diff")).toEqual([{ v: "+new", k: "addition" }, { v: "\n" }, { v: "-old", k: "deletion" }]);
  });

  it("knows HTML tags and attributes", () => {
    expect(highlight('<a href="x">', "html")).toEqual([{ v: "<" }, { v: "a", k: "name" }, { v: " " }, { v: "href", k: "attr" }, { v: "=" }, { v: '"x"', k: "string" }, { v: ">" }]);
  });
});
