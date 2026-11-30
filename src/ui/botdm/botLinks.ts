/**
 * Bots in DMs (web: interactions/botLinks.ts, BotStart.tsx): a bot link with
 * `?start` opens the conversation with the bot and puts Start above the
 * message box; Start sends the bot a `Start` interaction with the link's
 * payload. Stop bot blocks it; Restart bot unblocks it and presses Start.
 * The whole feature follows the server's `features.bot_dms`.
 */
import { i18n } from "@lingui/core";
import type { Channel, Client, User } from "@zrzur/sdk/solid";
import { useSyncExternalStore } from "react";

import { newUlid } from "@/ui/server/ulid";

/** Whether bots can be started in DMs on this server (`features.bot_dms`) */
export function botDmsOn(client: Client | undefined): boolean {
  return (client?.configuration?.features as { bot_dms?: boolean } | undefined)?.bot_dms === true;
}

/**
 * A start payload from a bot link (`/b/{id}?start=…`): 1-64 characters of
 * `A-Z`, `a-z`, `0-9`, `_` and `-`, as the server accepts them
 */
export function validStartPayload(value: string | null | undefined): value is string {
  return !!value && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

/**
 * Read a bot link's query: `start` alone opens the conversation; a payload
 * the server would refuse is dropped, the conversation still opens.
 * Undefined when the link has no `start`.
 */
export function startOf(query: Record<string, string | string[] | undefined> | URLSearchParams): { payload?: string } | undefined {
  let has: boolean;
  let value: string | undefined;
  if (query instanceof URLSearchParams) {
    has = query.has("start");
    value = query.get("start") ?? undefined;
  } else {
    has = "start" in query && query.start !== undefined;
    const raw = query.start;
    value = Array.isArray(raw) ? raw[0] : raw;
  }
  if (!has) return undefined;
  return validStartPayload(value) ? { payload: value } : {};
}

type StartState = {
  /** Bot links waiting for Start, by DM channel id (`""` = no payload) */
  waiting: Record<string, string>;
  /** Conversations where Start was pressed in this session */
  started: Record<string, true>;
  /** Start pressed and on its way, by DM channel id */
  busy: Record<string, true>;
};

let state: StartState = { waiting: {}, started: {}, busy: {} };
const listeners = new Set<() => void>();
function update(change: (s: StartState) => StartState) {
  state = change(state);
  for (const l of listeners) l();
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

const without = <T,>(record: Record<string, T>, key: string): Record<string, T> => {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
};

/** A bot link was opened: its conversation shows Start with this payload */
export function waitForStart(channelId: string, payload?: string) {
  update((s) => ({ ...s, waiting: { ...s.waiting, [channelId]: payload ?? "" }, started: without(s.started, channelId) }));
}

/** Start was pressed (or the person wrote): the link is used up */
export function markStarted(channelId: string) {
  update((s) => ({ ...s, waiting: without(s.waiting, channelId), started: { ...s.started, [channelId]: true } }));
}

/** The payload a bot link left for this conversation, if one is waiting */
export function waitingPayload(channelId: string): string | undefined {
  const payload = state.waiting[channelId];
  return payload ? payload : undefined;
}

/** Whether a bot link waits for Start in this conversation, and whether Start is on its way */
export function useBotStart(channelId: string): { waiting: boolean; busy: boolean } {
  const waiting = useSyncExternalStore(subscribe, () => state.waiting[channelId] !== undefined);
  const busy = useSyncExternalStore(subscribe, () => !!state.busy[channelId]);
  return { waiting, busy };
}

/** For tests: forget every waiting link */
export function resetBotStart() {
  update(() => ({ waiting: {}, started: {}, busy: {} }));
}

/** The bot of a DM with a bot, else nothing */
export function dmBot(channel: Channel | undefined): User | undefined {
  return channel?.type === "DirectMessage" && channel.recipient?.bot ? channel.recipient : undefined;
}

/**
 * Where Start shows in a conversation with a bot, if anywhere: only a bot
 * link that is waiting puts Start in the bar above the message box (web:
 * startPlace; a conversation with a bot has no card at its top).
 */
export function startPlace(client: Client | undefined, channel: Channel | undefined, waiting: boolean): "bar" | undefined {
  const bot = dmBot(channel);
  if (!botDmsOn(client) || !bot || bot.relationship === "Blocked") return undefined;
  return waiting ? "bar" : undefined;
}

type RawApi = { post: (path: string, body?: unknown) => Promise<unknown> };

/**
 * Press Start: the bot gets a `Start` interaction with the link's payload
 * (web: interactions/store runStart). A second press while the first is on
 * its way does nothing. Resolves true once the server accepted it.
 */
export async function runStart(client: Client, channelId: string, botId: string, payload?: string): Promise<boolean> {
  if (state.busy[channelId]) return false;
  update((s) => ({ ...s, busy: { ...s.busy, [channelId]: true } }));
  try {
    await (client.api as unknown as RawApi).post("/interactions/", {
      type: "Start",
      application_id: botId,
      channel_id: channelId,
      ...(payload ? { payload } : {}),
      nonce: newUlid(Date.now(), Math.random),
      locale: i18n.locale || "en",
    });
    markStarted(channelId);
    return true;
  } finally {
    update((s) => ({ ...s, busy: without(s.busy, channelId) }));
  }
}

/**
 * Open the conversation with a bot and let Start wait in it (web: Discover
 * messageBot, redirects bot-start). Resolves with the DM channel id, or
 * with `person` when the id is a person's (their profile opens instead).
 */
export async function openBotConversation(client: Client, botId: string, payload?: string): Promise<{ channelId: string } | { person: string }> {
  const user = client.users.get(botId) ?? (await client.users.fetch(botId));
  if (!user.bot) return { person: user.id };
  const channel = await user.openDM();
  waitForStart(channel.id, payload);
  return { channelId: channel.id };
}
