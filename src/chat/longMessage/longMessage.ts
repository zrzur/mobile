/**
 * A message longer than the limit becomes a text file, `message.txt`, as on
 * Discord (web: composition/longMessage.ts): pasted text that would take the
 * message over the limit, or the whole text when Enter or "Send as a file"
 * is pressed on a message that is already too long.
 *
 * Plain logic only; writing the file is in ./file.ts.
 */

/** The name Discord gives the file, kept so people recognise it */
export const LONG_MESSAGE_FILE_NAME = "message.txt";
export const LONG_MESSAGE_FILE_TYPE = "text/plain";

/**
 * Length of a message as the server counts it: Unicode characters (Rust
 * `chars().count()`), not UTF-16 units. An emoji such as 😀 is one, an
 * Arabic letter is one; a flag or a family emoji is several, as there.
 */
export function messageLength(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    // a high surrogate followed by a low one is a single character
    if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
    }
    count++;
  }
  return count;
}

/**
 * Size of the text once written to the file (UTF-8, as it is uploaded). A
 * lone half of a surrogate pair is written as U+FFFD (3 bytes), as
 * TextEncoder does.
 */
export function textFileSize(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** What the composer knows when text could become a file */
export interface LongMessageRules {
  /** Most characters in a message for this person (limits.message_length: 2000, Plus 4000) */
  maxLength: number;
  /** Whether files may be sent here */
  canUpload: boolean;
  /** Biggest file allowed here, in bytes */
  maxFileSize: number;
  /** Files already waiting in the draft */
  filesInDraft: number;
  /** Most files in one message (limits.message_attachments) */
  maxFiles: number;
}

/**
 * Whether this text can be turned into a file here: files are allowed, there
 * is room for one more, and the file is not too big. Otherwise the text stays
 * in the box and the "too long" note says what to do.
 */
export function canBecomeFile(text: string, rules: LongMessageRules): boolean {
  return rules.canUpload && text.trim().length > 0 && rules.filesInDraft < rules.maxFiles && textFileSize(text) <= rules.maxFileSize;
}

/**
 * Whether pasted text should become `message.txt` instead of going into the
 * box: the message would be over the limit with it. Exactly at the limit it is
 * pasted as text. The text around the caret counts, so a paste in the middle
 * of a message is judged on the whole message.
 */
export function pasteBecomesFile(pasted: string, before: string, after: string, rules: LongMessageRules): boolean {
  // the box sends its text trimmed, so the limit is checked the same way
  const result = (before + pasted + after).trim();
  return messageLength(result) > rules.maxLength && canBecomeFile(pasted, rules);
}

// ----- telling a paste apart on a phone -----

/**
 * React Native's TextInput has no event for pasted text (iOS and Android
 * report only the new value), and reading the clipboard to compare asks the
 * person for permission on iOS. A paste is therefore known by the jump: one
 * change that puts at least this many characters in at once. Typing adds one
 * character per change; a keyboard's word suggestion or autocorrection adds a
 * word. A smaller paste over the limit stays text, and the "too long" note
 * offers "Send as a file".
 */
export const PASTE_MIN_CHARS = 50;

/** One change of the box's text: what was before the change, what came in, what was after */
export type TextInsert = { before: string; inserted: string; after: string };

const isHigh = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isLow = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;

/**
 * What one change put into the box: the longest common start and end of the
 * old and new text are what stayed; the rest of the new text came in (it
 * replaced the selection, if any). before + inserted + after is always the
 * new text. Never splits an emoji's two halves.
 */
export function insertedText(previous: string, next: string): TextInsert {
  const most = Math.min(previous.length, next.length);
  let start = 0;
  while (start < most && previous.charCodeAt(start) === next.charCodeAt(start)) start++;
  // do not end the common start between the halves of a pair
  if (start > 0 && start < next.length && isHigh(next.charCodeAt(start - 1)) && isLow(next.charCodeAt(start))) start--;
  let end = 0;
  while (end < most - start && previous.charCodeAt(previous.length - 1 - end) === next.charCodeAt(next.length - 1 - end)) end++;
  if (end > 0 && next.length - end > 0 && isLow(next.charCodeAt(next.length - end)) && isHigh(next.charCodeAt(next.length - end - 1))) end--;
  return {
    before: next.slice(0, start),
    inserted: next.slice(start, next.length - end),
    after: next.slice(next.length - end),
  };
}

/**
 * The paste in a change of the box's text that should become `message.txt`
 * (undefined when the change stays in the box): a jump of PASTE_MIN_CHARS
 * or more that takes the message over the limit.
 */
export function pastedLongText(previous: string, next: string, rules: LongMessageRules): TextInsert | undefined {
  if (next.length - previous.length < 1) return undefined;
  const change = insertedText(previous, next);
  if (messageLength(change.inserted) < PASTE_MIN_CHARS) return undefined;
  return pasteBecomesFile(change.inserted, change.before, change.after, rules) ? change : undefined;
}
