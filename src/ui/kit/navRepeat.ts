/** How long a second push of the same page counts as the same tap (a fast double or quadruple tap) */
export const REPEAT_MS = 1000;

/**
 * Whether this push repeats the last one too soon: a channel tapped four
 * times quickly pushed it four times, and Back went through all four (owner,
 * 2026-12-02). Pure, for the tests.
 */
export function isRepeatPush(key: string, now: number, last: { key: string; at: number } | undefined): boolean {
  return !!last && last.key === key && now - last.at < REPEAT_MS;
}

/**
 * The chat page an href opens, when it opens one at its newest messages
 * (not a jump to a message): `/channel/[id]` as an object or a string.
 */
export function chatPageOf(href: unknown): string | undefined {
  if (typeof href === "string") {
    const m = /^\/channel\/([0-9A-Z]{26})\/?$/.exec(href);
    return m?.[1];
  }
  if (!href || typeof href !== "object") return undefined;
  const { pathname, params } = href as { pathname?: unknown; params?: Record<string, unknown> };
  if (pathname !== "/channel/[id]" || !params || typeof params.id !== "string") return undefined;
  if (params.message || params.jump) return undefined;
  return params.id;
}
