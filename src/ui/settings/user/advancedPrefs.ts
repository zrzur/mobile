import { useEffect, useSyncExternalStore } from "react";

import { secureStorage } from "@/lib/secureStorage";

import { readPrefs } from "./userPrefs";

/**
 * Settings → Advanced, kept on this device (web: the `appearance:*` and
 * `advanced:copy_id` settings, with the web's defaults). Read once, then
 * shared live with every screen that reads them (`useAdvancedPrefs`).
 */
export const ADVANCED_DEFAULTS = {
  /** web `appearance:compact_mode`: tighter message spacing */
  compactMode: false,
  /** web `appearance:profile_effects`: play profile effects (never with reduced motion) */
  profileEffects: true,
  /** web `appearance:name_styles`: fonts, colours and effects on names */
  nameStyles: true,
  /** web `advanced:copy_id`: "Copy ID" in menus */
  copyId: false,
  /** web `theme.messageSize`: the size of message text, 12–20 px */
  messageSize: 16,
};

export type AdvancedPrefs = typeof ADVANCED_DEFAULTS;

const KEY = "zrzur.prefs.advanced";

let prefs: AdvancedPrefs = ADVANCED_DEFAULTS;
let loaded = false;
/** changes made before the stored values were read: they win over them */
let early: Partial<AdvancedPrefs> | null = {};
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function load() {
  if (loaded) return;
  loaded = true;
  secureStorage
    .get(KEY)
    .catch(() => null)
    .then((raw) => {
      prefs = { ...readPrefs(raw, ADVANCED_DEFAULTS), ...early };
      early = null;
      emit();
    });
}

/** Change some advanced settings and save them on the device */
export function setAdvancedPrefs(change: Partial<AdvancedPrefs>) {
  prefs = { ...prefs, ...change };
  if (early) early = { ...early, ...change };
  emit();
  void secureStorage.set(KEY, JSON.stringify(prefs)).catch(() => {});
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The advanced settings, live */
export function useAdvancedPrefs(): AdvancedPrefs {
  useEffect(load, []);
  return useSyncExternalStore(
    subscribe,
    () => prefs,
    () => prefs,
  );
}
