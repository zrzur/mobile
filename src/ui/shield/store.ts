import type { Channel, Client, Message } from "@zrzur/sdk/solid";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import { useClient } from "@/client/ClientProvider";
import { jsonFile } from "@/chat/persist";
import { useSolid } from "@/sdk/bridge";

import { channelsChanges, cleanMode, isPendingRequest, isUnder18, mediaShield, mediaShieldMode, type MediaShieldMode, type RequestChange, requestChanges } from "./logic";

/**
 * Zrzur Shield's state for one signed-in client: which conversations wait
 * as message requests, and the account's age group. The installed SDK
 * (2.1.0 from npm) has no `Channel.requestFor`, so the marks come from the
 * gateway's raw events and `GET /users/dms` (see `requestChanges`).
 */
type Shield = {
  requests: Map<string, string>;
  /** Requests in the Spam folder (proposal 0026) */
  spam: Set<string>;
  /** People whose friend request waits in the Spam folder */
  spamFriends: Set<string>;
  band: string | null | undefined;
  version: number;
  listeners: Set<() => void>;
};

const shields = new WeakMap<Client, Shield>();

function emit(shield: Shield) {
  shield.version++;
  for (const listener of [...shield.listeners]) listener();
}

function apply(shield: Shield, changes: RequestChange[]) {
  let changed = false;
  for (const { id, requestFor, spam } of changes) {
    if (requestFor) {
      if (shield.requests.get(id) !== requestFor) {
        shield.requests.set(id, requestFor);
        changed = true;
      }
    } else if (requestFor === null && shield.requests.delete(id)) changed = true;
    if (spam === true && !shield.spam.has(id)) {
      shield.spam.add(id);
      changed = true;
    } else if ((spam === false || requestFor === null) && shield.spam.delete(id)) changed = true;
  }
  if (changed) emit(shield);
}

/** Read the marks of the conversation list again (also what pull to refresh fetched) */
export function noteDirectMessages(client: Client, channels: unknown[]) {
  apply(shieldOf(client), channelsChanges(channels));
}

function loadAge(client: Client, shield: Shield) {
  void client.account
    .fetchAge()
    .then((age) => {
      shield.band = age?.band ?? null;
      emit(shield);
    })
    .catch(() => {});
}

/**
 * The friend requests in the Spam folder (web spamRequests.ts), read on
 * every (re)connection and when a request comes in; one that can't be read
 * keeps what was known
 */
function loadSpamFriends(client: Client, shield: Shield) {
  void (client.api as unknown as { get(path: string): Promise<unknown> })
    .get("/users/@me/friend_requests/spam")
    .then((answer) => {
      if (!Array.isArray(answer)) return;
      const next = new Set(answer.filter((id): id is string => typeof id === "string"));
      if (next.size === shield.spamFriends.size && [...next].every((id) => shield.spamFriends.has(id))) return;
      shield.spamFriends = next;
      emit(shield);
    })
    .catch(() => {});
}

/** The client's Shield, listening to the gateway from the first use on */
function shieldOf(client: Client): Shield {
  let shield = shields.get(client);
  if (shield) return shield;
  const made: Shield = { requests: new Map(), spam: new Set(), spamFriends: new Set(), band: undefined, version: 0, listeners: new Set() };
  shields.set(client, made);
  const gateway = client.events as unknown as { on(name: "event", fn: (event: unknown) => void): void };
  gateway.on("event", (event) => {
    apply(made, requestChanges(event));
    const e = event as { type?: string; user?: { relationship?: string } } | null;
    // a reconnect: the age group may have changed while away
    if (e?.type === "Ready") {
      loadAge(client, made);
      loadSpamFriends(client, made);
    }
    // a new friend request may have gone to the Spam folder
    if (e?.type === "UserRelationship" && e.user?.relationship === "Incoming") loadSpamFriends(client, made);
  });
  const emitter = client as unknown as { on(name: "accountAgeUpdate", fn: (band: string) => void): void };
  emitter.on("accountAgeUpdate", (band) => {
    made.band = band;
    emit(made);
  });
  // already connected (the Ready event went by before the first use)
  if (client.ready()) {
    void client.api
      .get("/users/dms")
      .then((dms) => noteDirectMessages(client, dms as unknown[]))
      .catch(() => {});
    loadAge(client, made);
    loadSpamFriends(client, made);
  }
  shield = made;
  return shield;
}

/** Start listening as soon as the signed-in app appears (mounted with the notifications) */
export function attachShield(client: Client) {
  shieldOf(client);
}

function useShieldVersion(client: Client): number {
  const shield = shieldOf(client);
  return useSyncExternalStore(
    useCallback(
      (listener: () => void) => {
        shield.listeners.add(listener);
        return () => shield.listeners.delete(listener);
      },
      [shield],
    ),
    () => shield.version,
  );
}

/** Whether a conversation waits in Message requests now (for code outside React) */
export function isRequestNow(client: Client, channel: Channel | undefined): boolean {
  if (!channel) return false;
  return isPendingRequest({
    type: channel.type,
    requestFor: shieldOf(client).requests.get(channel.id),
    selfId: client.user?.id,
    relationship: channel.recipient?.relationship,
  });
}

/** Changes whenever the Shield's marks change: for counts read outside React state */
export function useShieldTick(): number {
  return useShieldVersion(useClient());
}

/** Whether this person's friend request waits in the Spam folder */
export function isSpamFriendNow(client: Client, userId: string | undefined): boolean {
  return !!userId && shieldOf(client).spamFriends.has(userId);
}

/** The people whose friend request waits in the Spam folder, as one sorted key */
export function useSpamFriendsKey(): string {
  const client = useClient();
  return spamFriendsKey(client, useShieldVersion(client));
}

function spamFriendsKey(client: Client, version: number): string {
  return version < 0 ? "" : [...shieldOf(client).spamFriends].sort().join(",");
}

/** Whether a conversation is a message request in the Spam folder now */
export function isSpamNow(client: Client, channel: Channel | undefined): boolean {
  return !!channel && shieldOf(client).spam.has(channel.id) && isRequestNow(client, channel);
}

/**
 * The ids of `which` that are message requests now, as one sorted key. The
 * Shield's version comes in as an argument: the React Compiler drops a bare
 * `void version` read, and a hook built on it would never recompute.
 */
function requestKey(client: Client, which: "requests" | "spam", version: number): string {
  const shield = shieldOf(client);
  const out: string[] = [];
  const ids = which === "spam" ? shield.spam : shield.requests.keys();
  for (const id of ids) if (isRequestNow(client, client.channels.get(id))) out.push(id);
  return `${version}:${out.sort().join(",")}`;
}

function useRequestKey(which: "requests" | "spam", ids: string[]): Set<string> {
  const client = useClient();
  const version = useShieldVersion(client);
  const key = useSolid(useCallback(() => requestKey(client, which, version), [client, which, version]));
  // only conversations of the list (a request closed elsewhere leaves it)
  const list = key.slice(key.indexOf(":") + 1);
  const wanted = new Set(list ? list.split(",") : []);
  return new Set(ids.filter((id) => wanted.has(id)));
}

/** Conversations waiting in Message requests, among `ids`, as a set */
export function useRequestIds(ids: string[]): Set<string> {
  return useRequestKey("requests", ids);
}

/** Message requests in the Spam folder, among `ids`, as a set (proposal 0026) */
export function useSpamIds(ids: string[]): Set<string> {
  return useRequestKey("spam", ids);
}

function requestNow(client: Client, channel: Channel | undefined, version: number): boolean {
  return version >= 0 && isRequestNow(client, channel);
}

/** Whether this conversation waits in Message requests for the signed-in person */
export function useIsRequest(channel: Channel | undefined): boolean {
  const client = useClient();
  const version = useShieldVersion(client);
  return useSolid(useCallback(() => requestNow(client, channel, version), [client, channel, version]));
}

/** Accept a message request: the conversation joins the other ones (web Channel.acceptRequest) */
export async function acceptRequest(client: Client, channelId: string) {
  const api = client.api as unknown as { post(path: string): Promise<unknown> };
  await api.post(`/channels/${channelId}/accept_request`);
  apply(shieldOf(client), [{ id: channelId, requestFor: null, spam: false }]);
}

/** Whether the signed-in person is under 18 (false until the server said) */
export function useUnder18(): boolean {
  const client = useClient();
  // the version in the expression, so a memoizing compiler re-reads the band
  const version = useShieldVersion(client);
  return version >= 0 && isUnder18(shieldOf(client).band);
}

/* The media choice, kept on this device (web localStorage zrzur:shield-media) */

const choiceFile = jsonFile<MediaShieldMode | undefined>("shield-media.json", cleanMode);
let saved: MediaShieldMode | undefined;
let savedLoaded = false;
const choiceListeners = new Set<() => void>();
let choiceVersion = 0;

function loadChoice() {
  if (savedLoaded) return;
  savedLoaded = true;
  void choiceFile.read().then((value) => {
    if (value === saved) return;
    saved = value;
    choiceVersion++;
    for (const listener of [...choiceListeners]) listener();
  });
}

/** Change the media choice (on this device); the Privacy settings call this */
export function setMediaShieldMode(mode: MediaShieldMode) {
  savedLoaded = true;
  saved = mode;
  choiceFile.write(mode, 0);
  choiceVersion++;
  for (const listener of [...choiceListeners]) listener();
}

const subscribeChoice = (listener: () => void) => {
  choiceListeners.add(listener);
  return () => {
    choiceListeners.delete(listener);
  };
};

/** The media choice in force for the signed-in person */
export function useMediaShieldMode(): MediaShieldMode {
  const minor = useUnder18();
  useEffect(loadChoice, []);
  // the version in the expression: `saved` is a module value the compiler doesn't track
  const version = useSyncExternalStore(subscribeChoice, () => choiceVersion);
  return mediaShieldMode(version >= 0 ? saved : undefined, minor);
}

/** How a message's pictures and videos are shown to the signed-in person (web mediaShieldFor) */
export function useMediaShieldFor(message: Message | undefined): "blur" | "block" | undefined {
  const mode = useMediaShieldMode();
  const who = useSolid(
    useCallback(() => {
      if (!message || mode === "off") return "";
      return `${message.channel?.type ?? ""}:${message.author?.self ? 1 : 0}:${message.author?.relationship === "Friend" ? 1 : 0}`;
    }, [message, mode]),
  );
  if (!who) return undefined;
  const [channelType, self, friend] = who.split(":");
  return mediaShield({ mode, channelType, fromSelf: self === "1", fromFriend: friend === "1" });
}
