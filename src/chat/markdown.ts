/**
 * A small, fast parser for the message text Zrzur sends: enough to show
 * messages the way the web app does (remark + remark-gfm + its Discord-style
 * plugins and sanitise.ts), without a heavy markdown library.
 *
 * Blocks: ```code```, > quote (lines next to each other are one quote),
 * `>>> ` (quotes the rest of the message), # to ###### headings, `-# small
 * text`, bulleted (- or *) and numbered (1. or 1)) lists, | tables |, plain lines.
 * Inline: **bold**, *italic* / _italic_, __underline__, ~~strike~~, `code`,
 * ||spoiler||, <@user>, <@&role> / <%role>, @everyone, @here (@online),
 * <#channel>, </command:id>, <t:seconds:format>, :custom emoji id:, links.
 * Maths (web remark-math): `$$ … $$` is a block, `$ … $` in a line is
 * written with Unicode symbols, in italics.
 */
import { inlineMathEnd, texToUnicode } from "./format/math";
import { type TimestampFormat, timestampFormat, timestampSeconds } from "./format/timestamps";

export type Inline =
  | { t: "text"; v: string }
  | { t: "bold" | "italic" | "underline" | "strike" | "spoiler"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "user"; id: string }
  | { t: "role"; id: string }
  | { t: "channel"; id: string }
  /** @everyone, and @here (or the older @online) for the members who are online */
  | { t: "everyone" | "here" }
  /** `</name sub:id>`: a bot command, tapped to use it */
  | { t: "command"; name: string; id: string }
  /** `<t:seconds:format>`: a moment in the reader's time zone */
  | { t: "time"; seconds: number; format: TimestampFormat }
  | { t: "emoji"; id: string }
  | { t: "link"; url: string; label?: string };

/**
 * Every block but a code block has `c`: its text as inline pieces, so a
 * place that draws text only (a bio, a preview) can show any block.
 */
export type Block =
  | { t: "para"; c: Inline[] }
  | { t: "quote"; c: Inline[] }
  | { t: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; c: Inline[] }
  /** `-# text`: a small, muted line (lines next to each other are one block) */
  | { t: "subtext"; c: Inline[] }
  /** one list item; `n` is the number an ordered item shows, `depth` how far it is nested (0 to 2) */
  | { t: "item"; ordered: boolean; n?: number; depth: number; c: Inline[] }
  /** a table: `c` is every cell on one line, for places that draw text only */
  | { t: "table"; head: Inline[][]; rows: Inline[][][]; align: ("start" | "center" | "end" | undefined)[]; c: Inline[] }
  | { t: "codeblock"; lang?: string; v: string }
  /** `$$ … $$`: TeX drawn as maths; `c` is it in Unicode, for places that draw text only */
  | { t: "math"; v: string; c: Inline[] };

const PAIRS: [string, "bold" | "underline" | "strike" | "spoiler" | "italic"][] = [
  ["**", "bold"],
  ["__", "underline"],
  ["~~", "strike"],
  ["||", "spoiler"],
  ["*", "italic"],
  ["_", "italic"],
];

const ULID = "[0-9A-Z]{26}";

const TOKEN = new RegExp(
  [
    `<@&(${ULID})>`, // 1 role
    `<%(${ULID})>`, // 2 role, as the web writes it
    `<@(${ULID})>`, // 3 user
    `<#(${ULID})>`, // 4 channel
    `:(${ULID}):`, // 5 custom emoji
    `<\\/([\\p{Ll}\\p{Lo}\\p{N}_-]{1,32}(?: [\\p{Ll}\\p{Lo}\\p{N}_-]{1,32}){0,2}):(${ULID})>`, // 6, 7 command
    `<t:([0-9]+)(?::(\\w))?>`, // 8, 9 timestamp
    `(@everyone|@here|@online)`, // 10 mass mention
    `\\[([^\\]\\n]{1,200})\\]\\((https?:\\/\\/[^\\s)]+)\\)`, // 11, 12 labelled link
    `<(https?:\\/\\/[^\\s>]+)>`, // 13 link in <> (no preview on the web)
    `(https?:\\/\\/[^\\s<]+[^\\s<.,:;"')\\]!?])`, // 14 bare link
  ].join("|"),
  "u",
);

/** The inline piece for a token match */
function tokenPiece(m: RegExpExecArray): Inline {
  if (m[1] || m[2]) return { t: "role", id: (m[1] || m[2])! };
  if (m[3]) return { t: "user", id: m[3] };
  if (m[4]) return { t: "channel", id: m[4] };
  if (m[5]) return { t: "emoji", id: m[5] };
  if (m[6] && m[7]) return { t: "command", name: m[6], id: m[7] };
  if (m[8] !== undefined) {
    // a number that is no real moment stays as the text that was written
    const seconds = timestampSeconds(m[8]);
    return seconds === undefined ? { t: "text", v: m[0] } : { t: "time", seconds, format: timestampFormat(m[9]) };
  }
  if (m[10]) return { t: m[10] === "@everyone" ? "everyone" : "here" };
  if (m[11] && m[12]) return { t: "link", url: m[12], label: m[11] };
  return { t: "link", url: (m[13] || m[14])! };
}

/** Parse one line (or quote body) into inline pieces */
export function parseInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer) out.push({ t: "text", v: buffer });
    buffer = "";
  };
  const push = (piece: Inline) => {
    if (piece.t === "text") buffer += piece.v;
    else {
      flush();
      out.push(piece);
    }
  };
  let i = 0;
  while (i < text.length) {
    // inline code wins over everything inside it
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ t: "code", v: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    // `$x^2$`: maths in the line, as Unicode in italics (a `$` with money after it stays text)
    if (text[i] === "$") {
      const end = inlineMathEnd(text, i);
      if (end > i) {
        flush();
        out.push({ t: "italic", c: [{ t: "text", v: texToUnicode(text.slice(i + 1, end)) }] });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === "\\" && i + 1 < text.length && /[*_~|`\\<:[@#>-]/.test(text[i + 1])) {
      buffer += text[i + 1];
      i += 2;
      continue;
    }
    let matched = false;
    if (depth < 4) {
      for (const [mark, kind] of PAIRS) {
        if (!text.startsWith(mark, i)) continue;
        const end = text.indexOf(mark, i + mark.length);
        // a pair needs text between the marks, and no space right inside them
        if (end <= i + mark.length) continue;
        const inner = text.slice(i + mark.length, end);
        if (/^\s|\s$/.test(inner)) continue;
        // `_` inside words (snake_case) is not italic
        if (mark === "_" && (/\w/.test(text[i - 1] ?? "") || /\w/.test(text[end + 1] ?? ""))) continue;
        flush();
        out.push({ t: kind, c: parseInline(inner, depth + 1) });
        i = end + mark.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const c = text[i];
    // tokens start with one of these; anything else is plain text
    if (c === "<" || c === ":" || c === "@" || c === "[" || c === "h") {
      const m = TOKEN.exec(text.slice(i));
      if (m && m.index === 0) {
        push(tokenPiece(m));
        i += m[0].length;
        continue;
      }
    }
    buffer += c;
    i++;
  }
  flush();
  return out;
}

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const SUBTEXT = /^-#[ \t]+(.*)$/;
const BULLET = /^( *)[-*][ \t]+(\S.*)$/;
const NUMBERED = /^( *)(\d{1,9})[.)][ \t]+(\S.*)$/;
const QUOTE = /^[ \t]*>(?!>>[ \t])[ \t]?(.*)$/;
const QUOTE_REST = /^[ \t]*>>>[ \t]+(.*)$/;
const TABLE_RULE = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

/** The cells of a table row (`| a | b |` or `a | b`) */
function cells(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|") && !row.endsWith("\\|")) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

/** Split text outside code blocks into blocks */
function textBlocks(text: string, blocks: Block[], state: { quoting: boolean }) {
  const lines = text.split("\n");
  let para: string[] = [];
  let quote: string[] | null = null;
  let small: string[] | null = null;
  /** the last list item, while more lines may continue it */
  let item: { block: Extract<Block, { t: "item" }>; lines: string[] } | null = null;
  /** numbers of ordered lists by depth, while a list goes on */
  let counters: (number | undefined)[] = [];

  const flushPara = () => {
    if (para.length) blocks.push({ t: "para", c: parseInline(para.join("\n")) });
    para = [];
  };
  const flushQuote = () => {
    if (quote) blocks.push({ t: "quote", c: parseInline(quote.join("\n")) });
    quote = null;
  };
  const flushSmall = () => {
    if (small) blocks.push({ t: "subtext", c: parseInline(small.join("\n")) });
    small = null;
  };
  const flushItem = () => {
    if (item) item.block.c = parseInline(item.lines.join("\n"));
    item = null;
  };
  const flushAll = () => {
    flushPara();
    flushQuote();
    flushSmall();
    flushItem();
  };

  for (let l = 0; l < lines.length; l++) {
    const line = lines[l];
    if (state.quoting) {
      (quote ??= []).push(line);
      continue;
    }
    const rest = QUOTE_REST.exec(line);
    if (rest) {
      // `>>> `: this line and every line after it are quoted (web sanitise quoteRest)
      flushAll();
      counters = [];
      state.quoting = true;
      quote = [rest[1]];
      continue;
    }
    const q = QUOTE.exec(line);
    if (q) {
      if (!quote) flushAll();
      counters = [];
      (quote ??= []).push(q[1]);
      continue;
    }
    flushQuote();

    const s = SUBTEXT.exec(line);
    if (s) {
      if (!small) {
        flushPara();
        flushItem();
      }
      counters = [];
      (small ??= []).push(s[1]);
      continue;
    }
    flushSmall();

    const h = HEADING.exec(line);
    if (h) {
      flushAll();
      counters = [];
      blocks.push({ t: "heading", level: h[1].length as 1 | 2 | 3 | 4 | 5 | 6, c: parseInline(h[2]) });
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      flushPara();
      flushItem();
      const indent = (bullet ?? numbered)![1].length;
      const depth = Math.min(2, Math.floor(indent / 2));
      counters = counters.slice(0, depth + 1);
      let n: number | undefined;
      if (numbered) {
        // an ordered list counts on from its first number, whatever the next ones say (web --start-number)
        n = counters[depth] === undefined ? Number(numbered[2]) : counters[depth]! + 1;
        counters[depth] = n;
      } else counters[depth] = undefined;
      const block: Extract<Block, { t: "item" }> = { t: "item", ordered: !!numbered, depth, c: [] };
      if (n !== undefined) block.n = n;
      blocks.push(block);
      item = { block, lines: [bullet ? bullet[2] : numbered![3]] };
      continue;
    }

    // a table: a row of cells, then a row of dashes with as many cells
    const next = lines[l + 1];
    if (line.includes("|") && next !== undefined && TABLE_RULE.test(next) && next.includes("-")) {
      const head = cells(line);
      const rule = cells(next);
      if (rule.length === head.length) {
        flushAll();
        counters = [];
        const align = rule.map((r) => (r.startsWith(":") && r.endsWith(":") ? "center" : r.endsWith(":") ? "end" : r.startsWith(":") ? "start" : undefined));
        const rows: Inline[][][] = [];
        l += 2;
        while (l < lines.length && lines[l].includes("|") && lines[l].trim()) {
          const row = cells(lines[l]);
          rows.push(head.map((_, i) => parseInline(row[i] ?? "")));
          l++;
        }
        l--;
        const headCells = head.map((cell) => parseInline(cell));
        const flat = [headCells, ...rows].flatMap((row) => row.flatMap((cell, i) => (i ? [{ t: "text" as const, v: " " }, ...cell] : cell)));
        blocks.push({ t: "table", head: headCells, rows, align, c: flat });
        continue;
      }
    }

    if (item) {
      // a line right under a list item goes on with it; an empty line ends the list
      if (line.trim()) {
        item.lines.push(line.trim());
        continue;
      }
      flushItem();
      counters = [];
    }
    para.push(line);
  }
  flushAll();
}

/** Split a message into blocks */
export function parseMessage(content: string): Block[] {
  const blocks: Block[] = [];
  // code blocks, and `$$ … $$` maths blocks (not inside code)
  const fence = /```([a-zA-Z0-9_+#-]*)\n?([\s\S]*?)```|\$\$([\s\S]+?)\$\$/g;
  const state = { quoting: false };
  let last = 0;
  let m: RegExpExecArray | null;
  const pushText = (text: string) => {
    if (text) textBlocks(text, blocks, state);
  };
  while ((m = fence.exec(content))) {
    pushText(content.slice(last, m.index).replace(/\n$/, ""));
    if (m[3] !== undefined) {
      const tex = m[3].trim();
      blocks.push({ t: "math", v: tex, c: [{ t: "text", v: texToUnicode(tex) }] });
    } else blocks.push({ t: "codeblock", lang: m[1] || undefined, v: m[2].replace(/\n$/, "") });
    last = m.index + m[0].length;
  }
  pushText(content.slice(last).replace(/^\n/, ""));
  return blocks;
}

/** Whether a message is only emoji (shown bigger, like the web) */
export function isEmojiOnly(blocks: Block[]): boolean {
  if (blocks.length !== 1 || blocks[0].t !== "para") return false;
  const pieces = blocks[0].c.filter((p) => !(p.t === "text" && !p.v.trim()));
  if (pieces.length === 0 || pieces.length > 6) return false;
  return pieces.every(
    (p) => p.t === "emoji" || (p.t === "text" && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|\s)+$/u.test(p.v)),
  );
}
