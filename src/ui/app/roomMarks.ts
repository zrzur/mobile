/**
 * What the channel list needs about voice rooms that the SDK this app ships
 * drops when it reads a channel: whether a voice channel is a room maker
 * (`voice.maker`, web `Channel.isRoomMaker`) and whether a room is locked
 * (`voice.locked`), hidden (`voice.hidden`) and whose temporary room it is
 * (`voice.temporary_for`), for the join check (roomAccess `canJoinVoice`). They are read off the raw channel data the API sends:
 * the gateway's `Ready`, `ChannelCreate` and `ChannelUpdate` events while
 * the list is attached, and a channel's own `GET /channels/:id` once per
 * session for a voice channel seen before that.
 */
import type { Client } from "@zrzur/sdk/solid";
import { useSyncExternalStore } from "react";

export type RoomMark = { maker: boolean; locked: boolean; hidden?: boolean; temporaryFor?: string };

type RawVoice = { maker?: unknown; locked?: unknown; hidden?: unknown; temporary_for?: unknown } | null | undefined;

const known = new Map<string, RoomMark>();
const asked = new Set<string>();
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

/** Note one channel's voice data; true when its marks changed */
function put(id: unknown, voice: RawVoice): boolean {
  if (typeof id !== "string") return false;
  const next: RoomMark = {
    maker: !!voice?.maker,
    locked: !!voice?.locked,
    hidden: !!voice?.hidden,
    temporaryFor: typeof voice?.temporary_for === "string" ? voice.temporary_for : undefined,
  };
  const before = known.get(id);
  if (before && before.maker === next.maker && before.locked === next.locked && !!before.hidden === next.hidden && before.temporaryFor === next.temporaryFor) return false;
  if (!before && !next.maker && !next.locked && !next.hidden && !next.temporaryFor) {
    // nothing to mark; remembered so it is not asked for again
    known.set(id, next);
    return false;
  }
  known.set(id, next);
  return true;
}

/** Read one gateway event; true when a mark changed */
export function readRoomEvent(event: unknown): boolean {
  const e = event as {
    type?: string;
    channels?: { _id?: string; voice?: RawVoice }[];
    _id?: string;
    voice?: RawVoice;
    id?: string;
    data?: { voice?: RawVoice };
    clear?: string[];
  } | null;
  if (!e || typeof e !== "object") return false;
  if (e.type === "Ready" && Array.isArray(e.channels)) {
    let any = false;
    for (const channel of e.channels) if (channel?.voice && put(channel._id, channel.voice)) any = true;
    return any;
  }
  if (e.type === "ChannelCreate") return e.voice ? put(e._id, e.voice) : false;
  if (e.type === "ChannelUpdate") {
    if (e.data && "voice" in e.data) return put(e.id, e.data.voice);
    if (e.clear?.includes("Voice")) return put(e.id, undefined);
  }
  return false;
}

/** Note channels the API sent in full (a server fetched with its channels) */
export function noteRoomChannels(channels: unknown[]) {
  let any = false;
  for (const c of channels) {
    const channel = c as { _id?: string; voice?: RawVoice } | null;
    if (channel?.voice && put(channel._id, channel.voice)) any = true;
  }
  if (any) changed();
}

const attached = new WeakSet<object>();

/** Follow the gateway for room marks, once per client */
export function attachRoomMarks(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const events = client.events as unknown as { on: (name: "event", listener: (event: unknown) => void) => void };
  events.on("event", (event) => {
    if (readRoomEvent(event)) changed();
  });
}

/**
 * Ask for the voice channels this session has no raw data of yet, each
 * once (a failed ask is tried again next time the list shows)
 */
export function fetchRoomMarks(client: Client, ids: string[]) {
  for (const id of ids) {
    if (known.has(id) || asked.has(id)) continue;
    asked.add(id);
    client.api
      .get(`/channels/${id}` as never)
      .then((raw: unknown) => {
        if (put(id, (raw as { voice?: RawVoice } | undefined)?.voice)) changed();
      })
      .catch(() => asked.delete(id));
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
/** A channel's room marks, live; only the rows whose marks changed draw again */
export function useRoomMark(id: string): RoomMark | undefined {
  const read = () => known.get(id);
  return useSyncExternalStore(subscribe, read, read);
}

/** Tests only */
export function resetRoomMarks() {
  known.clear();
  asked.clear();
}
