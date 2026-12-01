import { i18n } from "@lingui/core";
import { getLocales } from "expo-localization";
import { I18nManager, Platform } from "react-native";
import * as Updates from "expo-updates";

import { secureStorage } from "@/lib/secureStorage";

import { loadIntlData } from "./intlData";
import { type Locale, isRtl, pickLocale } from "./locale";

const LOCALE_KEY = "zrzur.locale";

/**
 * Each language's catalog (200 to 300 KB each) is required only when that
 * language is used: a require inside a function runs when it is called, so
 * start-up evaluates English and the chosen language, not all seven.
 */
function catalogOf(locale: Locale) {
  /* eslint-disable @typescript-eslint/no-require-imports */
  switch (locale) {
    case "ar":
      return require("./locales/ar/messages").messages;
    case "de":
      return require("./locales/de/messages").messages;
    case "es":
      return require("./locales/es/messages").messages;
    case "fr":
      return require("./locales/fr/messages").messages;
    case "ru":
      return require("./locales/ru/messages").messages;
    case "zh-Hans":
      return require("./locales/zh-Hans/messages").messages;
    default:
      return require("./locales/en/messages").messages;
  }
  /* eslint-enable @typescript-eslint/no-require-imports */
}

const loaded = new Set<Locale>();

/** Load a language's catalog once (English is always there as the source) */
export function loadCatalog(locale: Locale) {
  for (const l of new Set<Locale>(["en", locale])) {
    if (loaded.has(l)) continue;
    i18n.load(l, catalogOf(l));
    loaded.add(l);
  }
}

/** Load a language and make it the current one */
export function activateLocale(locale: Locale) {
  loadIntlData(locale);
  loadCatalog(locale);
  i18n.activate(locale);
}

/** Load the saved or device language and line the layout direction up with it */
export async function initI18n(): Promise<{ locale: Locale; reload: boolean }> {
  const saved = await secureStorage.get(LOCALE_KEY);
  const locale = pickLocale(
    saved,
    getLocales().map((l) => l.languageTag),
  );
  activateLocale(locale);
  return { locale, reload: applyDirection(locale) };
}

/**
 * Right-to-left for Arabic. On a phone the layout direction is fixed when the
 * app starts, so a change needs one reload; returns whether it does.
 */
function applyDirection(locale: Locale): boolean {
  const rtl = isRtl(locale);
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      document.documentElement.dir = rtl ? "rtl" : "ltr";
      document.documentElement.lang = locale;
    }
    return false;
  }
  I18nManager.allowRTL(true);
  // keep "left" and "right" in styles as written; we use start/end instead
  I18nManager.swapLeftAndRightInRTL(true);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

/** Switch language; reloads the app when the direction changes */
export async function changeLocale(locale: Locale): Promise<void> {
  await secureStorage.set(LOCALE_KEY, locale);
  activateLocale(locale);
  if (applyDirection(locale)) await reloadApp();
}

export async function reloadApp(): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.location?.reload();
    return;
  }
  await Updates.reloadAsync();
}

export { i18n };
