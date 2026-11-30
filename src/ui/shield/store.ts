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
  for (const { id, requestFor } of changes) {
    if (requestFor) {
      if (shield.requests.get(id) !== requestFor) {
        shield.requests.set(id, requestFor);
        changed = true;
      }
    } else if (shield.requests.delete(id)) changed = true;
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

/** The client's Shield, listening to the gateway from the first use on */
function shieldOf(client: Client): Shield {
  let shield = shields.get(client);
  if (shield) return shield;
  const made: Shield = { requests: new Map(), band: undefined, version: 0, listeners: new Set() };
  shields.set(client, made);
  const gateway = client.events as unknown as { on(name: "event", fn: (event: unknown) => void): void };
  gateway.on("event", (event) => {
    apply(made, requestChanges(event));
    // a reconnect: the age group may have changed while away
    if ((event as { type?: string } | null)?.type === "Ready") loadAge(client, made);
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

/** Conversations waiting in Message requests, among `ids`, as a set */
export function useRequestIds(ids: string[]): Set<string> {
  const client = useClient();
  const version = useShieldVersion(client);
  const key = useSolid(
    useCallback(() => {
      void version;
      const shield = shieldOf(client);
      const out: string[] = [];
      for (const id of shield.requests.keys()) if (isRequestNow(client, client.channels.get(id))) out.push(id);
      return out.sort().join(",");
    }, [client, version]),
  );
  // only conversations of the list (a request closed elsewhere leaves it)
  const wanted = new Set(key ? key.split(",") : []);
  return new Set(ids.filter((id) => wanted.has(id)));
}

/** Whether this conversation waits in Message requests for the signed-in person */
export function useIsRequest(channel: Channel | undefined): boolean {
  const client = useClient();
  const version = useShieldVersion(client);
  return useSolid(
    useCallback(() => {
      void version;
      return isRequestNow(client, channel);
    }, [client, channel, version]),
  );
}

/** Accept a message request: the conversation joins the other ones (web Channel.acceptRequest) */
export async function acceptRequest(client: Client, channelId: string) {
  const api = client.api as unknown as { post(path: string): Promise<unknown> };
  await api.post(`/channels/${channelId}/accept_request`);
  apply(shieldOf(client), [{ id: channelId, requestFor: null }]);
}

/** Whether the signed-in person is under 18 (false until the server said) */
export function useUnder18(): boolean {
  const client = useClient();
  useShieldVersion(client);
  return isUnder18(shieldOf(client).band);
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
  useSyncExternalStore(subscribeChoice, () => choiceVersion);
  return mediaShieldMode(saved, minor);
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
