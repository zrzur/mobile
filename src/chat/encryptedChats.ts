import { useSyncExternalStore } from "react";

/**
 * Chats this phone knows to be end-to-end encrypted (Zrzur 26.5, proposal
 * 0023): one where an encrypted message was seen, or where the server refused
 * a plain message with E2eeRequired. Only ids, only in memory (web
 * e2ee/registry). The phone cannot encrypt or decrypt yet: such a chat shows
 * its messages locked and a note in place of the message box.
 */
const chats = new Set<string>();
const listeners = new Set<() => void>();

export function markEncryptedChat(channelId: string) {
  if (chats.has(channelId)) return;
  chats.add(channelId);
  for (const listener of listeners) listener();
}

export function isEncryptedChat(channelId: string): boolean {
  return chats.has(channelId);
}

/** Forget them all (sign-out) */
export function forgetEncryptedChats() {
  if (!chats.size) return;
  chats.clear();
  for (const listener of listeners) listener();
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
