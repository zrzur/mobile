/**
 * The custom status edit (web: common/lib/statusPatch.ts): text, an optional
 * emoji, and when it clears itself.
 */

/** When a custom status clears itself */
export type StatusExpiry = "never" | "30m" | "1h" | "4h" | "today";

export const STATUS_EXPIRIES: StatusExpiry[] = ["never", "30m", "1h", "4h", "today"];

const MINUTE = 60_000;

/** The time a status set now with this choice runs out ("today" is the next local midnight, at least a minute away) */
export function statusExpiresAt(expiry: StatusExpiry, now = new Date()): string | undefined {
  const at = (minutes: number) => new Date(now.getTime() + minutes * MINUTE).toISOString();
  switch (expiry) {
    case "30m":
      return at(30);
    case "1h":
      return at(60);
    case "4h":
      return at(240);
    case "today": {
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      return new Date(Math.max(midnight.getTime(), now.getTime() + MINUTE)).toISOString();
    }
    default:
      return undefined;
  }
}

export type StatusEdit = {
  status?: { text?: string; emoji?: string; expires_at?: string };
  remove: ["StatusText"];
};

/**
 * The edit that sets a custom status. Text, emoji and expiry always replace
 * the old ones (remove StatusText, then set); nothing at all clears it.
 */
export function customStatusPatch(
  text: string,
  options: { emoji?: string; expiry?: StatusExpiry; keepExpiresAt?: string; now?: Date } = {},
): StatusEdit {
  const value = text.trim();
  const emoji = options.emoji || undefined;
  if (!value && !emoji) return { remove: ["StatusText"] };
  const status: NonNullable<StatusEdit["status"]> = {};
  if (value) status.text = value;
  if (emoji) status.emoji = emoji;
  const kept = options.keepExpiresAt && Date.parse(options.keepExpiresAt) > (options.now ?? new Date()).getTime() ? options.keepExpiresAt : undefined;
  const expiresAt = kept ?? statusExpiresAt(options.expiry ?? "never", options.now);
  if (expiresAt) status.expires_at = expiresAt;
  return { status, remove: ["StatusText"] };
}

/** What the emoji picker gives, as a status emoji: a custom emoji's id or the emoji itself (pack marks and joiners dropped) */
export function statusEmojiOf(entry: { kind: string; id?: string; text?: string }): string | undefined {
  if (entry.kind === "custom") return entry.id || undefined;
  return entry.text?.replace(/[\u{E0E0}-\u{E0E6}‌]/gu, "") || undefined;
}
