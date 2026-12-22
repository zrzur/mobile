/**
 * Let go of a channel's messages once no screen shows it (D3, very low RAM).
 *
 * Every page a chat loads goes into the client's message store, and the SDK
 * never takes anything out: after a few chats the phone held every message it
 * had ever shown, in the background too. When the last screen of a channel
 * (chat, thread, call chat) closes, its messages leave the store after a
 * short wait; opening the channel again within it keeps them. A later visit
 * opens from the phone's saved copy at once (messageCache), as before.
 *
 * Stays: the channel's last message (the lists show it), saved messages and
 * reminders that came due (their screens read the store).
 */

export const RELEASE_AFTER_MS = 20_000;

type Store = {
  delete(id: string): void;
  forEach(cb: (value: { channelId: string }, key: string) => void): void;
};

export type ReleaseDeps = {
  messages: Store;
  /** Ids that must stay: the channel's last message, saved messages, due reminders */
  keep: (channelId: string) => ReadonlySet<string>;
  setTimer?: (cb: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};

const shown = new Map<string, number>();
const waiting = new Map<string, unknown>();

/** Drop the channel's messages now, except those `keep` names; answers how many left */
export function releaseChannel(deps: Pick<ReleaseDeps, "messages" | "keep">, channelId: string): number {
  const keep = deps.keep(channelId);
  const gone: string[] = [];
  deps.messages.forEach((message, id) => {
    if (message?.channelId === channelId && !keep.has(id)) gone.push(id);
  });
  for (const id of gone) deps.messages.delete(id);
  return gone.length;
}

/**
 * A screen shows the channel: its messages stay until every screen showing
 * it has closed and the wait has passed. Answers the function to call when
 * the screen closes.
 */
export function holdChannel(deps: ReleaseDeps, channelId: string): () => void {
  const setTimer = deps.setTimer ?? ((cb, ms) => setTimeout(cb, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const pending = waiting.get(channelId);
  if (pending !== undefined) {
    clearTimer(pending);
    waiting.delete(channelId);
  }
  shown.set(channelId, (shown.get(channelId) ?? 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const left = (shown.get(channelId) ?? 1) - 1;
    if (left > 0) {
      shown.set(channelId, left);
      return;
    }
    shown.delete(channelId);
    waiting.set(
      channelId,
      setTimer(() => {
        waiting.delete(channelId);
        if (!shown.has(channelId)) releaseChannel(deps, channelId);
      }, RELEASE_AFTER_MS),
    );
  };
}

/** Tests and sign-out: forget every hold and every wait */
export function resetReleases(clearTimer: (h: unknown) => void = (h) => clearTimeout(h as ReturnType<typeof setTimeout>)) {
  for (const h of waiting.values()) clearTimer(h);
  waiting.clear();
  shown.clear();
}
