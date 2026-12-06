/**
 * Ignore (web client/ignored.ts, 26.3.6): someone you ignore can still
 * write to you and is not told, but nothing of theirs notifies you. The
 * server sends no push, ping, ringing or friend request alert from them;
 * here their conversation counts as muted (no unread mark, no count), a
 * message or ring of theirs that arrives while the app is open stays
 * silent, and their messages fold into "# ignored messages".
 *
 * The routes are not in the SDK's typed table, so they are called by path;
 * the other sessions of the account learn a change from `IgnoredUpdate`.
 * The list is a Solid signal, so the SDK's own reactive reads (a channel's
 * `muted`) follow it.
 */
import type { Client } from "@zrzur/sdk/solid";
import { useCallback, useMemo } from "react";
import { createSignal } from "solid-js";

import { useSolid } from "@/sdk/bridge";

type RawApi = {
  get(path: string): Promise<unknown>;
  put(path: string): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

const raw = (client: Client) => client.api as unknown as RawApi;

const [ignored, setIgnored] = createSignal<ReadonlySet<string>>(new Set());
/** Runs of ignored messages shown, by the ids they had when shown */
const [shown, setShown] = createSignal<ReadonlySet<string>>(new Set());

/** The people ignored, oldest first */
export const ignoredUsers = () => [...ignored()];

/** Whether this person is ignored */
export const isIgnored = (userId: string | undefined | null) => !!userId && ignored().has(userId);

/** A direct message with someone ignored: quiet like a muted one */
export function isIgnoredConversation(channel: { type: string; recipientIds?: Iterable<string> }): boolean {
  if (channel.type !== "DirectMessage" || !ignored().size) return false;
  // nobody can ignore themselves: any ignored id is the other person
  for (const id of channel.recipientIds ?? []) if (isIgnored(id)) return true;
  return false;
}

/** Take the server's answer (`{ users }`); anything else keeps what was known */
export function takeIgnored(answer: unknown) {
  const users = (answer as { users?: unknown } | undefined)?.users;
  if (Array.isArray(users)) setIgnored(new Set(users.filter((id): id is string => typeof id === "string")));
}

export async function ignoreUser(client: Client, userId: string) {
  takeIgnored(await raw(client).put(`/users/${userId}/ignore`));
}

export async function unignoreUser(client: Client, userId: string) {
  takeIgnored(await raw(client).delete(`/users/${userId}/ignore`));
}

/** Ignore or stop ignoring */
export const toggleIgnore = (client: Client, userId: string) => (isIgnored(userId) ? unignoreUser(client, userId) : ignoreUser(client, userId));

const attached = new WeakSet<Client>();

/**
 * Keep the list of this client: read on every (re)connection, and changes
 * from the account's other sessions as they come. A list that can't be
 * read keeps what was known.
 */
export function attachIgnored(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const load = () =>
    raw(client)
      .get("/users/@me/ignored")
      .then(takeIgnored)
      .catch(() => undefined);
  client.on("ready", load);
  (client.events as unknown as { on(name: "event", listener: (event: unknown) => void): void }).on("event", (event) => {
    const update = event as { type?: string; users?: unknown } | null;
    if (update?.type === "IgnoredUpdate") takeIgnored(update);
  });
}

/** Signed out or another account: nothing of the last one stays */
export function forgetIgnored() {
  setIgnored(new Set<string>());
  setShown(new Set<string>());
}

/** The runs of ignored messages shown now (see chat/rows buildRows) */
export const shownIgnoredRuns = () => shown();

/** Show a folded run of ignored messages, or fold it again */
export function toggleIgnoredRun(ids: string[], isShown: boolean) {
  const next = new Set(shown());
  for (const id of ids) {
    if (isShown) next.delete(id);
    else next.add(id);
  }
  setShown(next);
}

/** Whether this person is ignored, live */
export function useIgnored(userId: string | undefined | null): boolean {
  return useSolid(useCallback(() => isIgnored(userId), [userId]));
}

/** The people ignored, live (oldest first) */
export function useIgnoredUsers(): string[] {
  const key = useSolid(useCallback(() => ignoredUsers().join(","), []));
  return key ? key.split(",") : [];
}

/** Who is ignored and which of their runs are open, live: the message lists fold by it */
export function useIgnoredFolding(): { people: ReadonlySet<string>; shown: ReadonlySet<string> } {
  // the signals' sets are replaced on every change, so they keep their identity in between
  const people = useSolid(ignored);
  const shownRuns = useSolid(shown);
  return useMemo(() => ({ people, shown: shownRuns }), [people, shownRuns]);
}
