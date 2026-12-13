import type { Client, Server } from "@zrzur/sdk/solid";
import { fetchOwnStickers, fetchStickers, type Sticker, type UserSticker } from "@zrzur/sdk/solid/stickers";

/** What the picker needs of a sticker, yours or a server's */
export type StickerLike = Pick<Sticker | UserSticker, "_id" | "name" | "description" | "emoji" | "animated">;

/**
 * Stickers whose name, description or emoji holds every word typed
 * (web stickerStore.matchStickers), in their own order.
 */
export function matchStickers<T extends StickerLike>(list: T[], filter: string): T[] {
  const words = filter.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((s) => {
    const hay = `${s.name} ${s.description ?? ""} ${s.emoji ?? ""}`.toLocaleLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

type Loaded<T> = { at: number; list: T[]; limit: number };
const TTL = 60_000;
const own = new WeakMap<Client, Loaded<UserSticker>>();
const servers = new WeakMap<Client, Map<string, Loaded<Sticker>>>();

/** Your own stickers, from memory for a minute after the last load */
export async function loadOwnStickers(client: Client, fresh = false): Promise<Loaded<UserSticker>> {
  const kept = own.get(client);
  if (kept && !fresh && Date.now() - kept.at < TTL) return kept;
  const got = await fetchOwnStickers(client);
  const next = { at: Date.now(), list: got.stickers, limit: got.limit };
  own.set(client, next);
  return next;
}

/** A server's stickers, from memory for a minute after the last load */
export async function loadServerStickers(client: Client, server: Server, fresh = false): Promise<Loaded<Sticker>> {
  let map = servers.get(client);
  if (!map) servers.set(client, (map = new Map()));
  const kept = map.get(server.id);
  if (kept && !fresh && Date.now() - kept.at < TTL) return kept;
  const got = await fetchStickers(client, server);
  const next = { at: Date.now(), list: got.stickers, limit: got.limit };
  map.set(server.id, next);
  return next;
}

/** Forget your own stickers after a change (saved, removed), so the picker loads them again */
export function forgetOwnStickers(client: Client) {
  own.delete(client);
}
