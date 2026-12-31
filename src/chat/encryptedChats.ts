import { useSyncExternalStore } from "react";

import { jsonFile } from "./persist";

/**
 * Chats this phone knows to be end-to-end encrypted (Zrzur 26.5, proposal
 * 0023): one where an encrypted message was seen, or where the server refused
 * a plain message with E2eeRequired. A chat never goes back, so nothing
 * readable is sent there again, whatever the server answers later
 * (encryptedDoor.ts). Only ids, kept for the signed-in account of one server
 * and gone at sign-out. The phone cannot encrypt or decrypt yet: such a chat
 * shows its messages locked and a note in place of the message box.
 */
const chats = new Set<string>();
const listeners = new Set<() => void>();

type Saved = { scope: string; chats: string[] };
const file = jsonFile<Saved>("zrzur-encrypted-chats.json", (raw) => {
  const value = (raw ?? {}) as Partial<Saved>;
  return {
    scope: typeof value.scope === "string" ? value.scope : "",
    chats: Array.isArray(value.chats) ? value.chats.filter((id) => typeof id === "string") : [],
  };
});

/** Server and account the list belongs to; undefined while signed out */
let scope: string | undefined;
let loading: Promise<void> = Promise.resolve();

function tell() {
  for (const listener of listeners) listener();
}

function save() {
  if (scope) file.write({ scope, chats: [...chats] });
}

/** Read what this phone kept for the account (each new client asks; read once) */
export function loadEncryptedChats(server: string, account: string): Promise<void> {
  const wanted = `${server}|${account}`;
  if (scope === wanted) return loading;
  chats.clear();
  scope = wanted;
  tell();
  loading = file.read().then((saved) => {
    // signed out, or into another account, while the file was read
    if (scope !== wanted) return;
    const early = chats.size > 0;
    if (saved.scope === wanted) for (const id of saved.chats) chats.add(id);
    if (early) save();
    tell();
  });
  return loading;
}

/** Settles once the kept list is read: nothing is sent before that */
export const encryptedChatsLoaded = (): Promise<void> => loading;

export function markEncryptedChat(channelId: string) {
  if (chats.has(channelId)) return;
  chats.add(channelId);
  tell();
  // after the read, so the kept list is never replaced by a shorter one
  void loading.then(save);
}

export function isEncryptedChat(channelId: string): boolean {
  return chats.has(channelId);
}

/** Forget them all (sign-out) */
export function forgetEncryptedChats() {
  if (scope) file.write({ scope: "", chats: [] });
  scope = undefined;
  if (!chats.size) return;
  chats.clear();
  tell();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useEncryptedChat(channelId: string | undefined): boolean {
  return useSyncExternalStore(subscribe, () => !!channelId && chats.has(channelId));
}
