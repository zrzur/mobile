import type { Client } from "@zrzur/sdk/solid";
import { useSyncExternalStore } from "react";

import { assertNotEncrypted } from "../encryptedDoor";
import type { ScheduledMessage } from "./model";

/**
 * The calls for scheduled messages (`/users/@me/scheduled_messages`, web
 * scheduledStore) and the list the message box shows. The routes are not in
 * the SDK's typed table, so they are called by path, as keep.ts does.
 */
type RawApi = {
  get(path: string, params?: object): Promise<unknown>;
  post(path: string, body?: object): Promise<unknown>;
  patch(path: string, body?: object): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};
const raw = (client: Client) => client.api as unknown as RawApi;

type Answer = { scheduled: ScheduledMessage[]; max_pending: number; max_days_ahead: number };
type Snapshot = { list: ScheduledMessage[]; maxDays: number };

let snapshot: Snapshot = { list: [], maxDays: 30 };
let loadedFor: string | undefined;
const listeners = new Set<() => void>();
function set(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useScheduled = () => useSyncExternalStore(subscribe, () => snapshot);

/** Fetch the list again */
export async function refreshScheduled(client: Client) {
  const answer = (await raw(client).get("/users/@me/scheduled_messages")) as Answer;
  set({ list: answer.scheduled ?? [], maxDays: answer.max_days_ahead ?? 30 });
  return answer;
}

/** Fetch the list once per account (the message box asks when it opens) */
export function loadScheduledOnce(client: Client) {
  const who = client.user?.id;
  if (!who || loadedFor === who) return;
  loadedFor = who;
  refreshScheduled(client).catch(() => {
    loadedFor = undefined;
  });
}

export async function scheduleMessage(
  client: Client,
  data: { channel: string; content: string; send_at: number; silent: boolean; replies?: { id: string; mention: boolean }[] },
) {
  const made = (await raw(client).post("/users/@me/scheduled_messages", data)) as ScheduledMessage;
  set({ list: [...snapshot.list.filter((m) => m._id !== made._id), made] });
  return made;
}

export async function editScheduled(client: Client, id: string, data: { content?: string; send_at?: number; silent?: boolean }) {
  // the server keeps the words readable until their time; the other calls name their chat
  const channel = data.content ? snapshot.list.find((m) => m._id === id)?.channel : undefined;
  if (channel) await assertNotEncrypted(channel);
  const edited = (await raw(client).patch(`/users/@me/scheduled_messages/${id}`, data)) as ScheduledMessage;
  set({ list: snapshot.list.map((m) => (m._id === id ? edited : m)) });
  return edited;
}

export async function cancelScheduled(client: Client, id: string) {
  await raw(client).delete(`/users/@me/scheduled_messages/${id}`);
  set({ list: snapshot.list.filter((m) => m._id !== id) });
}

/** Sign-out and tests: forget the list */
export function resetScheduled() {
  loadedFor = undefined;
  set({ list: [], maxDays: 30 });
}
