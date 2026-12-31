/** Pins rules without the app around them (tested on their own); see pins.ts */

/** Most pins one person may have (the server checks it too) */
export const PINS_MAX = 20;

/** Distinct, non-empty ids, at most PINS_MAX, in their order */
export function cleanPins(input: unknown): string[] {
  const out: string[] = [];
  for (const id of Array.isArray(input) ? input : []) {
    if (typeof id === "string" && id && id.length <= 64 && !out.includes(id)) out.push(id);
    if (out.length === PINS_MAX) break;
  }
  return out;
}

/** The next list after pinning or unpinning; null when it does not fit */
export function togglePinList(current: string[], channelId: string, known?: (id: string) => boolean): string[] | null {
  if (current.includes(channelId)) return current.filter((id) => id !== channelId);
  // pins of chats that are gone make room
  const kept = known ? current.filter(known) : current;
  if (kept.length >= PINS_MAX) return null;
  return [...kept, channelId];
}
