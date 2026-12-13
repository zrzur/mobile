import type { Client } from "@zrzur/sdk/solid";
import { useSyncExternalStore } from "react";

import { PIXEL_BADGES } from "./serverTagPixels";

/**
 * Server tags (Zrzur 26.5, proposal 0025; web client/serverTags.ts): a short
 * label of up to 4 characters, one pixel badge and one colour that a
 * server turns on and any member wears after their name.
 *
 * The SDK keeps only the user fields it knows, so `server_tag` is read on
 * the way in, as the web does: every user the client takes in passes
 * `users.getOrCreate` or `users.hydrateIfNotHas`, and changes come as
 * `UserUpdate` (set, or cleared with `ServerTag`).
 */

type Raw = Record<string, unknown>;

/** The copy of a tag a person wears (`User.server_tag`) */
export type WornServerTag = { server: string; tag: string; badge: string; colour: string };

/** A badge the app can draw, else the shield (as the server falls back) */
export const serverTagBadgeOf = (value?: string | null): string => (value && value in PIXEL_BADGES ? value : "shield");

/** `#rrggbb` */
export const isTagColour = (value?: string | null): value is string => !!value && /^#[0-9a-f]{6}$/i.test(value);

/** A worn tag from the wire, or null */
export function wornOf(value: unknown): WornServerTag | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Raw;
  if (typeof raw.server !== "string" || typeof raw.tag !== "string") return null;
  return {
    server: raw.server,
    tag: raw.tag,
    badge: typeof raw.badge === "string" ? raw.badge : "shield",
    colour: typeof raw.colour === "string" ? raw.colour : "",
  };
}

/** user id → the tag they wear (null: none; missing: not known yet) */
const worn = new Map<string, WornServerTag | null>();
const listeners = new Set<() => void>();
function changed() {
  for (const listener of [...listeners]) listener();
}
function setWorn(id: string, tag: WornServerTag | null) {
  if (worn.has(id)) {
    const before = worn.get(id);
    const same = before === tag || (!!before && !!tag && before.server === tag.server && before.tag === tag.tag && before.badge === tag.badge && before.colour === tag.colour);
    if (same) return;
  }
  worn.set(id, tag);
  changed();
}

/** Take note of the tag a user wears, from any copy of the user */
export function noteServerTagUser(id: string, data: unknown) {
  if (!id || !data || typeof data !== "object") return;
  const raw = data as Raw;
  if ("server_tag" in raw) return setWorn(id, wornOf(raw.server_tag));
  // a whole copy of the user without the field wears none, unless a newer word already said otherwise
  if (typeof raw.username === "string" && !worn.has(id)) setWorn(id, null);
}

/** The tag beside a user's name, outside React */
export const serverTagOf = (user: string | undefined): WornServerTag | null | undefined => (user ? worn.get(user) : undefined);

/** Say which tag a user wears now (after choosing it in settings) */
export function setServerTagOf(user: string, tag: WornServerTag | null) {
  setWorn(user, tag ? { ...tag } : null);
}

/** Take the tag off everyone wearing this server's (it changed, or went) */
export function forgetServerTag(server: string) {
  let any = false;
  for (const [user, value] of worn) {
    if (value?.server === server) {
      worn.set(user, null);
      any = true;
    }
  }
  if (any) changed();
}

const idOf = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value && typeof value === "object" && typeof (value as Raw)._id === "string" ? ((value as Raw)._id as string) : undefined;

/** One gateway event, keeping the worn tags current */
export function readServerTagEvent(event: unknown) {
  const e = (event ?? {}) as Raw;
  const data = (e.data && typeof e.data === "object" ? e.data : undefined) as Raw | undefined;
  switch (e.type) {
    case "Ready":
      for (const user of (e.users as Raw[] | undefined) ?? []) if (typeof user?._id === "string") noteServerTagUser(user._id, user);
      return;
    case "UserUpdate": {
      const id = idOf(e.id);
      if (!id) return;
      if (data && "server_tag" in data) noteServerTagUser(id, data);
      if (Array.isArray(e.clear) && e.clear.includes("ServerTag")) setWorn(id, null);
      return;
    }
    case "ServerUpdate": {
      // the server's own tag changed or went: the copies people wear follow on their next update
      const id = idOf(e.id);
      if (id && Array.isArray(e.clear) && e.clear.includes("Tag")) forgetServerTag(id);
      return;
    }
    case "ServerDelete": {
      const id = idOf(e.id);
      if (id) forgetServerTag(id);
      return;
    }
  }
}

const attached = new WeakSet<object>();

/** Read `server_tag` from every user the client takes in and from the gateway, once per client */
export function attachServerTags(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const users = client.users as unknown as {
    getOrCreate?: (id: string, data: unknown, ...rest: unknown[]) => unknown;
    hydrateIfNotHas?: (id: string, data: unknown, ...rest: unknown[]) => unknown;
  };
  if (typeof users?.getOrCreate === "function") {
    const getOrCreate = users.getOrCreate.bind(users);
    users.getOrCreate = (id, data, ...rest) => {
      noteServerTagUser(id, data);
      return getOrCreate(id, data, ...rest);
    };
  }
  if (typeof users?.hydrateIfNotHas === "function") {
    const hydrateIfNotHas = users.hydrateIfNotHas.bind(users);
    users.hydrateIfNotHas = (id, data, ...rest) => {
      noteServerTagUser(id, data);
      return hydrateIfNotHas(id, data, ...rest);
    };
  }
  const events = client.events as unknown as { on?: (name: "event", listener: (event: unknown) => void) => void };
  events?.on?.("event", readServerTagEvent);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The tag a person wears (re-renders when it changes) */
export function useServerTag(userId: string | undefined): WornServerTag | null | undefined {
  // the snapshot is the tag itself (the Map keeps one object per change), so a
  // memoizing compiler cannot keep an old answer
  return useSyncExternalStore(subscribe, () => serverTagOf(userId));
}

/** Sign-out and tests: start from nothing */
export function resetServerTags() {
  worn.clear();
  changed();
}
