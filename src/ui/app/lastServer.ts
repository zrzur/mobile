import { useSyncExternalStore } from "react";

import { secureStorage } from "@/lib/secureStorage";

/** The server opened last, so "Servers" goes back to it (web: getLastActiveServerPath) */
let current: string | undefined;
const KEY = "zrzur.lastServer";

secureStorage.get(KEY).then((value) => {
  if (value && !current) current = value;
});

export const lastServer = {
  get: () => current,
  set(id: string) {
    if (current === id) return;
    current = id;
    void secureStorage.set(KEY, id);
  },
};

/**
 * The channel or conversation opened last from a list, per place (a server
 * id, or "home"), for this session. The list marks it, so coming back shows
 * where you were (web: the open channel's row stays selected beside the chat).
 */
const opened = new Map<string, string>();
const listeners = new Set<() => void>();

export const lastOpened = {
  get: (place: string) => opened.get(place),
  set(place: string, id: string) {
    if (opened.get(place) === id) return;
    opened.set(place, id);
    for (const l of listeners) l();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** The id last opened in `place`, kept up to date */
export function useLastOpened(place: string): string | undefined {
  return useSyncExternalStore(lastOpened.subscribe, () => opened.get(place));
}
