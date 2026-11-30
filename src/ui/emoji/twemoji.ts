/**
 * Unicode emoji as the web draws them (web: markdown/emoji/UnicodeEmoji.tsx,
 * codepoint.ts, flagAsset.ts): find emoji in text, drop the old style marks,
 * and name the Twemoji 14.0.2 file of each one. An emoji Twemoji has no file
 * for stays text, in the device's own emoji.
 */
import bundledFlags from "./bundledFlags.json";
import type { EmojiStyle } from "./emojiStyle";
import twemojiKeys from "./twemojiKeys.json";

/** Where the web serves its emoji files */
export const EMOJI_ORIGIN = "https://app.zrzur.com";
const TWEMOJI_BASE = `${EMOJI_ORIGIN}/emoji/twemoji-14.0.2/`;
const FLAGS_BASE = `${EMOJI_ORIGIN}/emoji/flags-twemoji-14.0.2/`;
/** The web's cache mark on the flag files */
const FLAGS_VERSION = "20261024";

/** Every Twemoji file the web serves */
const TWEMOJI = new Set<string>(twemojiKeys as string[]);
/** The country flags the web serves on their own */
const FLAGS = new Set<string>(bundledFlags as string[]);

export const UNICODE_ZWNJ = "‌";

/**
 * Older messages carry a mark (U+E0E0 to U+E0E6) for the style their sender
 * used. It is read and dropped: every reader sees emoji in their own style.
 */
const RE_PACK_MARK = /[-]/g;

export const dropPackMarks = (text: string) => (/[-]/.test(text) ? text.replace(RE_PACK_MARK, "") : text);

const RI = "[\\u{1F1E6}-\\u{1F1FF}]";
const MOD = "[\\u{1F3FB}-\\u{1F3FF}]";
/** one picture: a pictograph, its variation or skin tone, and tag letters (England, Scotland, Wales) */
const ELEMENT = `\\p{Extended_Pictographic}(?:\\uFE0F|${MOD}){0,2}(?:[\\u{E0020}-\\u{E007E}]+\\u{E007F})?`;
const KEYCAP = "[#*0-9]\\uFE0F?\\u20E3";

/**
 * One emoji, with an optional style mark in front (web RE_UNICODE_EMOJI):
 * a flag, a keycap, a joined sequence, or a lone regional letter (after a
 * zero-width non-joiner, as the web inserts them)
 */
const EMOJI_SOURCE = `[\\uE0E0-\\uE0E6]?(?:${RI}${RI}|${KEYCAP}|${ELEMENT}(?:\\u200D${ELEMENT})*|\\u200C?${RI})`;

/** A new global regex each time, so callers never share `lastIndex` */
export const unicodeEmojiRegex = () => new RegExp(EMOJI_SOURCE, "gu");

const RE_REGIONAL = new RegExp(`^${RI}$`, "u");

/** A single regional letter (🇦), not a flag */
export const isRegionalIndicator = (emoji: string) => RE_REGIONAL.test(emoji);

/** Code points in hex joined with "-" (web codepoint.ts) */
export function toCodepoint(input: string): string {
  const out: string[] = [];
  for (const char of input) out.push(char.codePointAt(0)!.toString(16));
  return out.join("-");
}

const withoutFe0f = (key: string) =>
  key
    .split("-")
    .filter((part) => part !== "fe0f")
    .join("-");

/** The style mark and the joiner the web puts before a lone letter are not part of the file name */
const bareText = (text: string) => text.replace(/^[-]/, "").replace(/^‌/, "");

/**
 * The Twemoji file of an emoji: Twemoji names a file by its code points,
 * with the variation selector (fe0f) left out except in joined sequences
 * (as twemoji's own parser does); both spellings are tried
 */
export function twemojiKey(text: string): string | undefined {
  const full = toCodepoint(bareText(text));
  if (TWEMOJI.has(full)) return full;
  const bare = withoutFe0f(full);
  return TWEMOJI.has(bare) ? bare : undefined;
}

/** The web's own file of a country flag it offers */
export function flagAssetKey(text: string): string | undefined {
  const key = withoutFe0f(toCodepoint(bareText(text)));
  return FLAGS.has(key) ? key : undefined;
}

/**
 * The picture of an emoji in a style, or "" to draw it as text in the
 * device's own emoji. Phones have every flag in their own font, so in the
 * device style flags stay text too (the web draws them for Windows).
 */
export function unicodeEmojiUrl(style: EmojiStyle, text: string): string {
  if (style !== "twemoji") return "";
  const flag = flagAssetKey(text);
  if (flag) return `${FLAGS_BASE}${flag}.svg?v=${FLAGS_VERSION}`;
  const key = twemojiKey(text);
  return key ? `${TWEMOJI_BASE}${key}.svg` : "";
}

/** A lone sign that reads as text unless asked for as emoji (©, ™, ↔ without U+FE0F) */
const RE_TEXT_DEFAULT = /^[^\p{Emoji_Presentation}\u{1F1E6}-\u{1F1FF}]$/u;
const isEmojiMatch = (match: string) => !RE_TEXT_DEFAULT.test(dropPackMarks(match));

export type EmojiPiece = { t: "text"; v: string } | { t: "emoji"; v: string };

/** Text cut into words and emoji, style marks dropped */
export function splitEmoji(text: string): EmojiPiece[] {
  const out: EmojiPiece[] = [];
  const re = unicodeEmojiRegex();
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (!isEmojiMatch(m[0])) continue;
    if (m.index > last) out.push({ t: "text", v: dropPackMarks(text.slice(last, m.index)) });
    out.push({ t: "emoji", v: dropPackMarks(m[0]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: "text", v: dropPackMarks(text.slice(last)) });
  return out.filter((p) => p.v.length > 0);
}

/** How many emoji a piece of text has, or -1 when it has anything else but spaces */
export function countOnlyEmoji(text: string): number {
  let count = 0;
  const rest = text.replace(unicodeEmojiRegex(), (match) => {
    if (!isEmojiMatch(match)) return match;
    count++;
    return "";
  });
  return dropPackMarks(rest).trim().length ? -1 : count;
}
