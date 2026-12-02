import { useEffect, useSyncExternalStore } from "react";

import { secureStorage } from "@/lib/secureStorage";

import { type MotionArea, type MotionAreas, type PhaseSettings, AREA_DEFINITIONS, decodeAreas, defaultAreas, encodeAreas, patchArea } from "./motionPresets";

/**
 * The animation editor's settings (web: the Motion store's `areas`), kept
 * on this device. Read once, then shared live with every part that moves.
 */
const KEY = "zrzur.prefs.motion";

let areas: MotionAreas = defaultAreas();
let loaded = false;
/** the saved values are in */
let read = false;
/** a change made before the saved values were read wins over them */
let early: MotionAreas | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function save(next: MotionAreas) {
  areas = next;
  if (!read) early = next;
  emit();
  void secureStorage.set(KEY, encodeAreas(next)).catch(() => {});
}

export function loadMotionPrefs() {
  if (loaded) return;
  loaded = true;
  secureStorage
    .get(KEY)
    .catch(() => null)
    .then((raw) => {
      areas = early ?? decodeAreas(raw);
      early = null;
      read = true;
      emit();
    });
}

/** Change a part's style, duration, curve or direction (both phases, as the web's simple view) */
export function setAreaPhase(area: MotionArea, patch: Partial<PhaseSettings>) {
  save(patchArea(areas, area, patch));
}

/** Turn one part's animation on or off (web: Animate this part) */
export function setAreaEnabled(area: MotionArea, enabled: boolean) {
  save({ ...areas, [area]: { ...areas[area], enabled } });
}

/** Put one part, or every part, back to the defaults (web Motion.reset) */
export function resetMotion(area?: MotionArea) {
  if (!area) return save(defaultAreas());
  const d = AREA_DEFINITIONS[area].defaults;
  save({ ...areas, [area]: { enabled: d.enabled, enter: { ...d.enter }, exit: { ...d.exit } } });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Every part's settings, live */
export function useMotionAreas(): MotionAreas {
  useEffect(loadMotionPrefs, []);
  return useSyncExternalStore(
    subscribe,
    () => areas,
    () => areas,
  );
}

/** The settings now, outside React (event handlers) */
export function motionAreasNow(): MotionAreas {
  loadMotionPrefs();
  return areas;
}
