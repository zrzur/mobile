import { jsonFile } from "./persist";

/**
 * The newest page of the channels opened lately, kept on the phone so a
 * channel opens with its messages at once, before the network answers (as
 * Discord does for its recent channels). The fresh page from the server
 * then takes their place, edits and deletions included. Belongs to one
 * account: another account starts empty, and signing out clears it.
 */

/** A page as the API sends it (`include_users`) */
export type RawPage = { messages: { _id: string }[]; users: { _id: string }[]; members?: { _id: { user: string; server: string } }[] };

type Entry = { at: number; page: RawPage };
type Saved = { owner?: string; channels: Record<string, Entry> };

/** How many channels and messages a channel are kept */
export const CACHE_CHANNELS = 30;
export const CACHE_MESSAGES = 50;

const empty = (): Saved => ({ channels: {} });

function clean(raw: unknown): Saved {
  if (!raw || typeof raw !== "object") return empty();
  const v = raw as Partial<Saved>;
  const channels: Record<string, Entry> = {};
  for (const [id, entry] of Object.entries(v.channels ?? {})) {
    const page = (entry as Entry | undefined)?.page;
    if (typeof (entry as Entry)?.at === "number" && page && Array.isArray(page.messages) && Array.isArray(page.users)) channels[id] = entry as Entry;
  }
  return { owner: typeof v.owner === "string" ? v.owner : undefined, channels };
}

const file = jsonFile<Saved>("message-cache.json", clean);
let state: Saved | undefined;
let reading: Promise<Saved> | undefined;

async function load(): Promise<Saved> {
  if (state) return state;
  reading ??= file.read().then((saved) => (state = saved));
  return reading;
}

/** Keep the newest `CACHE_CHANNELS` channels; pure, tested */
export function pruneChannels(channels: Record<string, Entry>, keep = CACHE_CHANNELS): Record<string, Entry> {
  const ids = Object.keys(channels).sort((a, b) => channels[b].at - channels[a].at);
  return Object.fromEntries(ids.slice(0, keep).map((id) => [id, channels[id]]));
}

/** The last page saved for a channel, for this account */
export async function cachedPage(owner: string, channelId: string): Promise<RawPage | undefined> {
  const saved = await load();
  if (saved.owner !== owner) return undefined;
  return saved.channels[channelId]?.page;
}

/** Save the newest page of a channel (only the newest `CACHE_MESSAGES` and their people) */
export async function savePage(owner: string, channelId: string, page: RawPage) {
  const saved = await load();
  const messages = page.messages.slice(0, CACHE_MESSAGES);
  const authors = new Set(messages.map((m) => (m as { author?: string }).author));
  const next: Saved = {
    owner,
    channels: pruneChannels({
      ...(saved.owner === owner ? saved.channels : {}),
      [channelId]: {
        at: Date.now(),
        page: { messages, users: page.users.filter((u) => authors.has(u._id)), members: page.members?.filter((m) => authors.has(m._id.user)) },
      },
    }),
  };
  state = next;
  file.write(next, 1500);
}

/** Forget everything (signing out) */
export function clearMessageCache() {
  state = empty();
  file.write(state, 0);
}
