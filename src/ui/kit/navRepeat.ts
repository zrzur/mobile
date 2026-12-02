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
