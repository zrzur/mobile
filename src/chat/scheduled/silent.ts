/**
 * Silent messages (Zrzur 26.5, web scheduled/silent): sent without a push or
 * desktop notification. The message flag SuppressNotifications is bit 1
 * (value 2); the app already draws it on messages. Two ways to send one:
 * start the text with `@silent` (as Discord does; the word is taken off
 * before sending) or turn on "Send silently" in the "+" panel, for the next
 * message.
 */

/** The message flags value of a silent message */
export const SILENT_FLAG = 1 << 1;

const PREFIX = /^@silent(?:\s+|$)/i;

/** Take a leading `@silent` off the text: the text to send and whether it is silent */
export function takeSilentPrefix(content: string | undefined): { content: string; silent: boolean } {
  const text = content ?? "";
  const match = PREFIX.exec(text);
  if (!match) return { content: text, silent: false };
  return { content: text.slice(match[0].length), silent: true };
}
