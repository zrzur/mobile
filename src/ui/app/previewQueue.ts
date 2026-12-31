/**
 * The last message of a conversation on screen that has none loaded, asked
 * for once (Discord shows every row's last line; the store only had the ones
 * opened lately). Two at a time, each conversation once per run, and only
 * the rows the list draws ask, so a long list costs a handful of small
 * requests. The message itself is asked for by its ID: the newest one in the
 * chat can be a server call line, which the server does not count as the last
 * message (and the chat hides).
 */
type Fetchable = { id: string; lastMessageId?: string; fetchMessage(messageId: string): Promise<unknown> };

const LIMIT = 2;
const asked = new Set<string>();
const waiting: Fetchable[] = [];
let running = 0;

function pump() {
  while (running < LIMIT && waiting.length) {
    const channel = waiting.shift()!;
    running++;
    void channel
      .fetchMessage(channel.lastMessageId!)
      .catch(() => {
        // a later run may ask again
        asked.delete(channel.id);
      })
      .finally(() => {
        running--;
        pump();
      });
  }
}

/** Ask once for the newest message of `channel` */
export function requestPreview(channel: Fetchable) {
  if (!channel.lastMessageId || asked.has(channel.id)) return;
  asked.add(channel.id);
  waiting.push(channel);
  pump();
}

/** Forget what was asked (sign-out; tests) */
export function resetPreviewQueue() {
  asked.clear();
  waiting.length = 0;
  running = 0;
}
