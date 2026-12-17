import { useEffect, useSyncExternalStore } from "react";

import { secureStorage } from "@/lib/secureStorage";

/**
 * Settings kept on this device only (web: local stores, not synced):
 * streamer mode, the media-player consent and nameplates. Read once from storage,
 * then shared live by every screen that uses them.
 */
type Prefs = {
  /** web `privacy:streamer_mode` */
  streamerMode: boolean;
  /** web `privacy:streamer_on_share`: on while sharing the screen */
  streamerOnShare: boolean;
  /** streamer mode was turned on by a share (it goes off with it) */
  streamerByShare: boolean;
  /** web: always load media players from other sites */
  alwaysLoadPlayers: boolean;
  /** providers the user allowed one by one (e.g. "YouTube") */
  allowedPlayers: string[];
  /** nameplates behind names in member lists; off on the phone by default (K44) */
  showNameplates: boolean;
};

const KEY = "zrzur.local_prefs";
const DEFAULTS: Prefs = { streamerMode: false, streamerOnShare: false, streamerByShare: false, alwaysLoadPlayers: false, allowedPlayers: [], showNameplates: false };

let prefs: Prefs = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function load() {
  if (loaded) return;
  loaded = true;
  secureStorage
    .get(KEY)
    .then((saved) => {
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<Prefs>;
      prefs = {
        streamerMode: parsed.streamerMode === true,
        streamerOnShare: parsed.streamerOnShare === true,
        streamerByShare: parsed.streamerByShare === true,
        alwaysLoadPlayers: parsed.alwaysLoadPlayers === true,
        allowedPlayers: Array.isArray(parsed.allowedPlayers) ? parsed.allowedPlayers.filter((p) => typeof p === "string") : [],
        showNameplates: parsed.showNameplates === true,
      };
      emit();
    })
    .catch(() => {});
}

/** Change some local settings and save them on the device */
export function setLocalPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change };
  emit();
  void secureStorage.set(KEY, JSON.stringify(prefs)).catch(() => {});
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The local settings, live */
export function useLocalPrefs(): Prefs {
  useEffect(load, []);
  return useSyncExternalStore(
    subscribe,
    () => prefs,
    () => prefs,
  );
}

/**
 * A screen share starts or ends (web rtc/streamerShare followScreenShare):
 * with "Turn on while sharing your screen", streamer mode comes on with the
 * share and goes off with it, unless the person had turned it on themselves.
 */
export function followScreenShare(sharing: boolean) {
  load();
  if (sharing) {
    if (prefs.streamerOnShare && !prefs.streamerMode) setLocalPrefs({ streamerMode: true, streamerByShare: true });
  } else if (prefs.streamerByShare) setLocalPrefs({ streamerMode: false, streamerByShare: false });
}

/** Whether streamer mode is on (hides email, tag, invite codes) */
export function useStreamerMode(): boolean {
  return useLocalPrefs().streamerMode;
}
