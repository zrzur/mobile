import type { Client } from "@zrzur/sdk/solid";
import { batch } from "solid-js";

import { cachedPage, cachedStart, saveStart } from "@/chat/messageCache";

/**
 * The account's servers, channels, people and emoji from the last Ready,
 * kept on the phone so the app draws them at once on the next start instead
 * of empty placeholders while the live connection comes up (2–3 s on a
 * phone network; Discord does the same). Everything goes in as a partial:
 * the real Ready then replaces each one with its fresh copy, and whatever
 * it no longer lists (a server left, a channel deleted) is removed.
 * Belongs to one account and is cleared with the message cache on sign-out.
 */

type Raw = { _id: unknown };
type Member = { _id: { server: string; user: string } };
export type StartData = { users: Raw[]; servers: Raw[]; members: Member[]; channels: Raw[]; emojis: Raw[] };

type ReadyEvent = { type: "Ready"; users?: Raw[]; servers?: Raw[]; members?: Member[]; channels?: Raw[]; emojis?: Raw[] };

/** A huge account (thousands of members) is not worth the disk and the parse */
export const MAX_START_ITEMS = 20_000;

const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** The parts of a Ready kept for the next start, or nothing when it is too big */
export function startDataFrom(event: ReadyEvent): StartData | undefined {
  const data: StartData = {
    users: list(event.users),
    servers: list(event.servers),
    members: list(event.members),
    channels: list(event.channels),
    emojis: list(event.emojis),
  };
  const count = data.users.length + data.servers.length + data.members.length + data.channels.length + data.emojis.length;
  return count > MAX_START_ITEMS ? undefined : data;
}

/** A saved copy in the expected shape, or nothing */
export function cleanStartData(raw: unknown): StartData | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const v = raw as Record<string, unknown>;
  if (!Array.isArray(v.users) || !Array.isArray(v.servers) || !Array.isArray(v.channels)) return undefined;
  const ok = (x: unknown) => !!x && typeof x === "object" && typeof (x as Raw)._id === "string";
  const okMember = (x: unknown) => {
    const id = (x as Member | null)?._id;
    return !!id && typeof id.server === "string" && typeof id.user === "string";
  };
  return {
    users: v.users.filter(ok) as Raw[],
    servers: v.servers.filter(ok) as Raw[],
    members: list<unknown>(v.members).filter(okMember) as Member[],
    channels: v.channels.filter(ok) as Raw[],
    emojis: list<unknown>(v.emojis).filter(ok) as Raw[],
  };
}

/** The SDK keeps members under server id + user id, joined */
const memberKey = (id: Member["_id"]) => id.server + id.user;

type Loose = {
  has(id: unknown): boolean;
  getOrCreate(id: unknown, data: unknown): unknown;
  delete(id: unknown): void;
  keys(): Iterable<unknown>;
  isPartial(id: unknown): boolean;
};

/**
 * Draw the saved copy into the client before the live Ready. Returns the
 * ids put in, so the Ready can drop the ones it no longer lists.
 */
export function preloadStart(client: Client, data: StartData) {
  const put = {
    users: new Set<string>(),
    servers: new Set<string>(),
    members: new Set<string>(),
    channels: new Set<string>(),
    emojis: new Set<string>(),
  };
  const c = client as unknown as Record<"users" | "servers" | "serverMembers" | "channels" | "emojis", Loose>;
  batch(() => {
    for (const user of data.users) {
      const id = user._id as string;
      if (c.users.has(id)) continue;
      const made = c.users.getOrCreate(id, { ...user, partial: true }) as { relationship?: string };
      put.users.add(id);
      if (made.relationship === "User") (client as { user?: unknown }).user = made;
    }
    for (const server of data.servers) {
      const id = server._id as string;
      if (c.servers.has(id)) continue;
      c.servers.getOrCreate(id, { ...server, partial: true });
      put.servers.add(id);
    }
    for (const member of data.members) {
      const key = memberKey(member._id);
      if (c.serverMembers.has(key)) continue;
      c.serverMembers.getOrCreate(member._id, { ...member, partial: true });
      put.members.add(key);
    }
    for (const channel of data.channels) {
      const id = channel._id as string;
      if (c.channels.has(id)) continue;
      c.channels.getOrCreate(id, { ...channel, partial: true });
      put.channels.add(id);
    }
    for (const emoji of data.emojis) {
      const id = emoji._id as string;
      if (c.emojis.has(id)) continue;
      c.emojis.getOrCreate(id, { ...emoji, partial: true });
      put.emojis.add(id);
    }
  });
  return put;
}

/** After the live Ready: drop what the saved copy had and the Ready no longer lists */
export function dropStale(client: Client, put: ReturnType<typeof preloadStart>, ready: StartData) {
  const c = client as unknown as Record<"users" | "servers" | "serverMembers" | "channels" | "emojis", Loose>;
  const ids = (items: Raw[]) => new Set(items.map((x) => x._id as string));
  const live = {
    users: ids(ready.users),
    servers: ids(ready.servers),
    channels: ids(ready.channels),
    emojis: ids(ready.emojis),
    members: new Set(ready.members.map((m) => memberKey(m._id))),
  };
  batch(() => {
    for (const [name, collection] of [
      ["users", c.users],
      ["servers", c.servers],
      ["channels", c.channels],
      ["emojis", c.emojis],
    ] as const) {
      // still a partial after the Ready: the Ready did not send it again
      for (const id of put[name]) if (!live[name].has(id) && collection.has(id) && collection.isPartial(id)) collection.delete(id);
    }
    for (const key of put.members) if (!live.members.has(key) && c.serverMembers.has(key) && c.serverMembers.isPartial(key)) c.serverMembers.delete(key);
  });
}

/**
 * The last message of each conversation the phone kept (the message cache
 * holds the newest page of the chats opened lately), so the list shows its
 * "You: …" lines at once instead of after each chat is opened (Discord does).
 * A message the store has is left as it is; a fresh page replaces these.
 */
export async function seedPreviews(client: Client, owner: string, channels: Raw[]) {
  const wanted = channels
    .map((c) => c as Raw & { channel_type?: string; last_message_id?: string })
    .filter((c) => (c.channel_type === "DirectMessage" || c.channel_type === "Group") && typeof c.last_message_id === "string");
  const found = await Promise.all(
    wanted.map(async (c) => {
      const page = await cachedPage(owner, c._id as string).catch(() => undefined);
      const message = page?.messages.find((m) => m._id === c.last_message_id) as (Raw & { author?: string }) | undefined;
      return message && page ? { message, author: page.users.find((u) => u._id === message.author) } : undefined;
    }),
  );
  const c = client as unknown as Record<"users" | "messages", Loose>;
  batch(() => {
    for (const hit of found) {
      if (!hit || c.messages.has(hit.message._id)) continue;
      if (hit.author && !c.users.has(hit.author._id)) c.users.getOrCreate(hit.author._id, { ...hit.author, partial: true });
      c.messages.getOrCreate(hit.message._id, hit.message);
    }
  });
}

/**
 * Wire one client: the saved copy goes in as soon as it is read (unless the
 * Ready came first), and every Ready is kept for the next start.
 */
export function attachStartSnapshot(client: Client, owner: string): () => void {
  let alive = true;
  let put: ReturnType<typeof preloadStart> | undefined;
  void cachedStart(owner).then((raw) => {
    const data = cleanStartData(raw);
    if (!alive || !data || client.ready()) return;
    try {
      put = preloadStart(client, data);
    } catch {
      put = undefined;
    }
    void seedPreviews(client, owner, data.channels).catch(() => {});
  });
  const onEvent = (event: { type?: string }) => {
    if (event?.type !== "Ready") return;
    const data = startDataFrom(event as ReadyEvent);
    if (put && data) {
      try {
        dropStale(client, put, data);
      } catch {
        // a stale entry stays until the next start; nothing else depends on it
      }
    }
    put = undefined;
    if (data) saveStart(owner, () => data);
  };
  // registered after the client's own listener (made in its constructor): the Ready is in the store by now
  client.events.on("event", onEvent as never);
  return () => {
    alive = false;
    client.events.off("event", onEvent as never);
  };
}
