/**
 * The live parts of a voice room the installed SDK drops (backend:
 * channels/voice_status.rs, call_react.rs, voice_state.rs `watching`), read
 * from the gateway's raw events as `ui/app/roomMarks.ts` does for the room's
 * marks:
 *
 * - the room's status line, set by the people in it,
 * - quick reactions in a call, an emoji over a tile for a moment,
 * - who has whose shared screen open.
 *
 * A server without these routes sends none of the events; the buttons stay
 * away until `probeRoomRoutes` has seen the route answer.
 */
import type { Client } from "@zrzur/sdk/solid";

import { createStore } from "./store";

/** How long a reaction stays on the tile (desktop: voice/reactions.rs SHOWN) */
export const REACTION_MS = 3500;
/** The ones offered first; the ones you use most come before them */
export const USUAL_REACTIONS = ["👍", "❤️", "😂", "👏", "🎉", "😮", "🔥", "👋"] as const;
/** The longest status line (backend: DataVoiceStatus) */
export const STATUS_MAX = 100;
/** How long the list of open screens stays the same before the server is told (desktop: watching.rs SETTLE) */
export const WATCH_SETTLE_MS = 1200;

export type CallReaction = { channel: string; emoji: string; at: number; /** a second one of the same person moves again */ serial: number };

export type RoomLive = {
  /** Status line by channel */
  status: Record<string, string>;
  /** channel → who watches → whose screens */
  watching: Record<string, Record<string, readonly string[]>>;
  /** The newest reaction of each person */
  reactions: Record<string, CallReaction>;
};

export const NO_LIVE: RoomLive = { status: {}, watching: {}, reactions: {} };

export const roomLive = createStore<RoomLive>(NO_LIVE);

type RawPerson = { id?: string; watching?: unknown };
type RawRoom = { id?: string; participants?: RawPerson[]; status?: string | null };

const without = <T,>(record: Record<string, T>, key: string): Record<string, T> => {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
};

const idList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

function setStatus(live: RoomLive, channel: string, status: unknown): RoomLive {
  const text = typeof status === "string" ? status : "";
  if ((live.status[channel] ?? "") === text) return live;
  return { ...live, status: text ? { ...live.status, [channel]: text } : without(live.status, channel) };
}

function setWatching(live: RoomLive, channel: string, user: string, list: readonly string[]): RoomLive {
  const room = live.watching[channel] ?? {};
  if ((room[user] ?? []).join() === list.join()) return live;
  const next = list.length ? { ...room, [user]: list } : without(room, user);
  return { ...live, watching: Object.keys(next).length ? { ...live.watching, [channel]: next } : without(live.watching, channel) };
}

/** A room as the server lists it whole */
function setRoom(live: RoomLive, room: RawRoom): RoomLive {
  if (!room.id) return live;
  let next = setStatus({ ...live, watching: without(live.watching, room.id) }, room.id, room.status);
  for (const person of room.participants ?? []) if (person?.id) next = setWatching(next, room.id, person.id, idList(person.watching));
  return next;
}

/**
 * One gateway event. `emptied` says whether a room has nobody left: the last
 * person leaving clears the status line, which the server does not send.
 */
export function readLiveEvent(live: RoomLive, event: unknown, emptied: (channel: string, left: string) => boolean, now: number): RoomLive {
  const e = event as {
    type?: string;
    id?: string;
    user?: string;
    from?: string;
    to?: string;
    channel_id?: string;
    emoji?: string;
    status?: string | null;
    state?: RawPerson;
    data?: { watching?: unknown };
    voice_states?: RawRoom[];
  } | null;
  if (!e || typeof e !== "object") return live;
  const leave = (channel: string, user: string) => {
    const next = setWatching(live, channel, user, []);
    return emptied(channel, user) ? setStatus(next, channel, "") : next;
  };
  switch (e.type) {
    case "Ready":
      // the whole list: a room left out is empty
      return Array.isArray(e.voice_states) ? e.voice_states.reduce(setRoom, { ...live, status: {}, watching: {} }) : live;
    case "ServerCreate":
      return (e.voice_states ?? []).reduce(setRoom, live);
    case "VoiceStatusUpdate":
      return e.id ? setStatus(live, e.id, e.status) : live;
    case "VoiceChannelJoin":
      return e.id && e.state?.id ? setWatching(live, e.id, e.state.id, idList(e.state.watching)) : live;
    case "UserVoiceStateUpdate":
      return e.channel_id && e.id && e.data && "watching" in e.data ? setWatching(live, e.channel_id, e.id, idList(e.data.watching)) : live;
    case "VoiceChannelLeave":
      return e.id && e.user ? leave(e.id, e.user) : live;
    case "VoiceChannelMove": {
      if (!e.from || !e.user) return live;
      const next = leave(e.from, e.user);
      return e.to && e.state?.id ? setWatching(next, e.to, e.state.id, idList(e.state.watching)) : next;
    }
    case "VoiceReaction": {
      if (!e.channel_id || !e.user || !e.emoji) return live;
      const serial = (live.reactions[e.user]?.serial ?? 0) + 1;
      return { ...live, reactions: { ...live.reactions, [e.user]: { channel: e.channel_id, emoji: e.emoji, at: now, serial } } };
    }
    default:
      return live;
  }
}

/** Who has `sharer`'s screen open in this call */
export function watchersOf(live: RoomLive, channel: string | undefined, sharer: string): string[] {
  const room = channel ? live.watching[channel] : undefined;
  if (!room) return [];
  return Object.keys(room)
    .filter((user) => user !== sharer && room[user].includes(sharer))
    .sort();
}

/** Yours first, filled up with the usual ones, eight in all, none twice ("❤" and "❤️" are one) */
export function offeredReactions(mine: readonly string[], usual: readonly string[] = USUAL_REACTIONS): string[] {
  const plain = (e: string) => e.replace(/️/g, "");
  const out: string[] = [];
  for (const emoji of [...mine, ...usual]) if (out.length < usual.length && !out.some((o) => plain(o) === plain(emoji))) out.push(emoji);
  return out;
}

/** One line, whatever was pasted (the server does the same) */
export function cleanStatus(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(" ").slice(0, STATUS_MAX);
}

/**
 * Whether you may set the room's status (desktop: may_set_status): somebody
 * is in the room, it is no stage, and you manage the channel or are in the
 * room yourself and may speak.
 */
export function maySetStatus(s: { voice: boolean; stage: boolean; people: number; inRoom: boolean; manage: boolean; speak: boolean }): boolean {
  return s.voice && !s.stage && s.people > 0 && (s.manage || (s.inRoom && s.speak));
}

/**
 * Whose shared screens are open here, told to the server only once it
 * settles: tiles come and go while the call is laid out again, and every
 * report goes to everybody in the channel.
 */
export class WatchingReport {
  #told = "";
  #timer: ReturnType<typeof setTimeout> | undefined;
  #open = "";

  constructor(private readonly tell: (ids: string[]) => void) {}

  set(ids: readonly string[]) {
    const open = [...new Set(ids)].sort().join(",");
    if (open === this.#open) return;
    this.#open = open;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      if (this.#open === this.#told) return;
      this.#told = this.#open;
      this.tell(this.#open ? this.#open.split(",") : []);
    }, WATCH_SETTLE_MS);
  }

  /** The call ended: the server forgets it with the seat */
  reset() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#told = "";
    this.#open = "";
  }
}

// --- routes the server may not have -----------------------------------------

export type RoomRoutes = { reactions: boolean; status: boolean };
export const roomRoutes = createStore<RoomRoutes>({ reactions: false, status: false });

/** An address the server does not know: 404 or 405 without a reason of the route's own (the SDK says "Unknown") */
export function unknownRoute(error: unknown): boolean {
  const e = error as { status?: number; type?: unknown } | null;
  return !!e && typeof e === "object" && (e.status === 404 || e.status === 405) && (!e.type || e.type === "Unknown" || e.type === "NotFound");
}

/** Whether a failed probe came from the route itself (the API's own typed error), not from the network */
export function routeAnswered(error: unknown): boolean {
  const type = (error as { type?: unknown } | null)?.type;
  return typeof type === "string" && !["RateLimited", "NotFound", "Unknown", "InternalError"].includes(type);
}

type RawApi = { post(path: string, body?: unknown): Promise<unknown>; put(path: string, body?: unknown): Promise<unknown> };
const apiOf = (client: Client) => client.api as unknown as RawApi;
const at = (channel: string, rest: string) => `/channels/${encodeURIComponent(channel)}/${rest}`;

let probed = new WeakSet<object>();

/**
 * Ask once per sign-in whether the server has these routes: a reaction that
 * is no emoji is refused by the route itself and reaches nobody. Both routes
 * came with the same server version.
 */
export async function probeRoomRoutes(client: Client, channel: string): Promise<void> {
  if (probed.has(client)) return;
  probed.add(client);
  try {
    await apiOf(client).post(at(channel, "call_reactions/none"));
    roomRoutes.set({ reactions: true, status: true });
  } catch (error) {
    if (routeAnswered(error)) roomRoutes.set({ reactions: true, status: true });
    // offline or rate limited: the next call asks again
    else if (!unknownRoute(error)) probed.delete(client);
  }
}

export async function reactInCall(client: Client, channel: string, emoji: string): Promise<void> {
  try {
    await apiOf(client).post(at(channel, `call_reactions/${encodeURIComponent(emoji)}`));
  } catch (error) {
    if (!unknownRoute(error)) throw error;
    roomRoutes.set((r) => ({ ...r, reactions: false }));
  }
}

/** Set the status line; an empty one clears it */
export async function setRoomStatus(client: Client, channel: string, status: string): Promise<void> {
  try {
    await apiOf(client).put(at(channel, "voice_status"), { status: cleanStatus(status) });
  } catch (error) {
    if (!unknownRoute(error)) throw error;
    roomRoutes.set((r) => ({ ...r, status: false }));
  }
}

const attached = new WeakSet<object>();

/** Follow the gateway, once per client */
export function attachRoomLive(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const events = client.events as unknown as { on: (name: "event", listener: (event: unknown) => void) => void };
  const emptied = (channel: string, left: string) => {
    const people = client.channels.get(channel)?.voiceParticipants;
    return !people || ![...people.keys()].some((id) => id !== left);
  };
  events.on("event", (event) => {
    const before = roomLive.get().reactions;
    roomLive.set((live) => readLiveEvent(live, event, emptied, Date.now()));
    const after = roomLive.get().reactions;
    if (after === before) return;
    const user = (event as { user: string }).user;
    const { serial } = after[user];
    // away when its time is over, unless a newer one took its place
    setTimeout(() => {
      roomLive.set((live) => (live.reactions[user]?.serial === serial ? { ...live, reactions: without(live.reactions, user) } : live));
    }, REACTION_MS);
  });
}

/** Tests only */
export function resetRoomLive() {
  roomLive.set(NO_LIVE);
  roomRoutes.set({ reactions: false, status: false });
  probed = new WeakSet();
}
