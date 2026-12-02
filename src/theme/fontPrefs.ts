import * as Font from "expo-font";
import { useEffect, useSyncExternalStore } from "react";

import { secureStorage } from "@/lib/secureStorage";

import { type FontChoice, type FontPrefs, FONT_DEFAULTS, INTERFACE_FONTS, MONO_FONTS, findFont, fontFiles, familyName, fontUrl, parseFontPrefs } from "./fontChoices";

/**
 * The chosen interface and code fonts (web: theme.interfaceFont and
 * theme.monospaceFont), kept on this device. A chosen font is downloaded
 * with expo-font (which keeps it for the session); until it is in, and when
 * it cannot be (offline), the bundled default stays. `fontFamily()` reads
 * the fonts in effect from here; the theme context re-renders the app when
 * they change (ThemeProvider).
 */
const KEY = "zrzur.prefs.fonts";

let prefs: FontPrefs = FONT_DEFAULTS;
/** fonts whose files are all loaded, by id */
const ready = new Set<string>();
/** loads under way, by id (one per font, shared) */
const loading = new Map<string, Promise<boolean>>();
/** fonts whose 400 weight is loaded (the picker shows each name in its own font) */
const previews = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version += 1;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Load a font's files; true once every weight it has is in */
function loadFont(font: FontChoice): Promise<boolean> {
  if (!font.source || ready.has(font.id)) return Promise.resolve(true);
  const running = loading.get(font.id);
  if (running) return running;
  const files = fontFiles(font);
  const missing = Object.fromEntries(Object.entries(files).filter(([family]) => !Font.isLoaded(family)));
  const job = (Object.keys(missing).length ? Font.loadAsync(missing) : Promise.resolve())
    .then(() => {
      ready.add(font.id);
      previews.add(font.id);
      emit();
      return true;
    })
    // offline or a failed download: the default stays, a later choice tries again
    .catch(() => false)
    .finally(() => loading.delete(font.id));
  loading.set(font.id, job);
  return job;
}

let started: Promise<void> | undefined;

/** Read the saved choice and start loading it (from the root layout, before the first screen) */
export function loadFontPrefs(): Promise<void> {
  started ??= secureStorage
    .get(KEY)
    .catch(() => null)
    .then(async (raw) => {
      prefs = parseFontPrefs(raw);
      emit();
      const jobs = [findFont(INTERFACE_FONTS, prefs.interface), findFont(MONO_FONTS, prefs.mono)].filter((f): f is FontChoice => !!f).map(loadFont);
      await Promise.all(jobs);
    });
  return started;
}

/**
 * Wait for the saved fonts, at most `ms`: a font kept from earlier is in at
 * once and the first screen draws with it; a slow network never holds the
 * start, the font swaps in when it arrives.
 */
export function fontsAtStart(ms: number): Promise<void> {
  return Promise.race([loadFontPrefs().catch(() => {}), new Promise<void>((resolve) => setTimeout(resolve, ms))]);
}

/**
 * Choose fonts: saved, then loaded. Resolves once both are done, so the
 * caller can restart the app with the font in (Android draws text already on
 * screen in the font it had; a restart puts the new one everywhere at once).
 */
export async function setFontPrefs(change: Partial<FontPrefs>): Promise<void> {
  prefs = { ...prefs, ...change };
  emit();
  await secureStorage.set(KEY, JSON.stringify(prefs)).catch(() => {});
  const font = change.interface ? findFont(INTERFACE_FONTS, change.interface) : change.mono ? findFont(MONO_FONTS, change.mono) : undefined;
  if (font) await loadFont(font);
}

/** The interface font in effect: the chosen one once it is loaded */
export function interfaceFont(): FontChoice | undefined {
  const font = findFont(INTERFACE_FONTS, prefs.interface);
  return font?.source && ready.has(font.id) ? font : undefined;
}

/** The code font in effect: undefined is the device's monospace */
export function monoFont(): FontChoice | undefined {
  const font = findFont(MONO_FONTS, prefs.mono);
  return font?.source && ready.has(font.id) ? font : undefined;
}

/** Load the regular weight of each font in a list, for the picker (web: onOpened loads every font) */
export function loadPreviews(list: FontChoice[]) {
  for (const font of list) {
    if (!font.source || previews.has(font.id)) continue;
    const family = familyName(font, 400);
    const url = fontUrl(font, 400);
    if (!url) continue;
    if (Font.isLoaded(family)) {
      previews.add(font.id);
      continue;
    }
    Font.loadAsync({ [family]: url })
      .then(() => {
        previews.add(font.id);
        emit();
      })
      .catch(() => {});
  }
}

/** The family to show a font's name in, once its regular weight is in */
export function previewFamily(font: FontChoice): string | undefined {
  return font.source && previews.has(font.id) ? familyName(font, 400) : undefined;
}

/** A number that changes whenever a font comes in or the choice changes (re-render on it) */
export function useFontsVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
}

/** The saved choice, live */
export function useFontPrefs(): FontPrefs {
  useEffect(() => {
    void loadFontPrefs();
  }, []);
  useFontsVersion();
  return prefs;
}

/** Whether a chosen font is still on its way (a load under way) */
export function fontLoading(id: string): boolean {
  return loading.has(id);
}
