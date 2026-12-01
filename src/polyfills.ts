/**
 * What the SDK and the app expect from a browser but Hermes (the phone's
 * engine) does not have. Imported first, before anything else loads.
 *
 * - crypto.getRandomValues: `ulid` (message ids) needs it; Expo's crypto
 *   module gives secure random bytes on Android and iOS.
 * - Intl: Hermes has DateTimeFormat and a basic NumberFormat, but no
 *   PluralRules (Lingui plurals crash with "undefined cannot be used as a
 *   constructor"), RelativeTimeFormat, ListFormat or DisplayNames. The
 *   formatjs `polyfill` entries install themselves only where a feature is
 *   missing, so browsers keep their own. Only English locale data loads
 *   here; the active language's data is required by activateLocale
 *   (i18n/intlData.ts), so start-up does not build all seven languages.
 *   Order matters: each one builds on the ones before it.
 */
import { getRandomValues } from "expo-crypto";

import "@formatjs/intl-getcanonicallocales/polyfill.js";
import "@formatjs/intl-locale/polyfill.js";

import "@formatjs/intl-pluralrules/polyfill.js";
import "@formatjs/intl-pluralrules/locale-data/en.js";

import "@formatjs/intl-numberformat/polyfill.js";
import "@formatjs/intl-numberformat/locale-data/en.js";

import "@formatjs/intl-relativetimeformat/polyfill.js";
import "@formatjs/intl-relativetimeformat/locale-data/en.js";

import "@formatjs/intl-listformat/polyfill.js";
import "@formatjs/intl-listformat/locale-data/en.js";

import "@formatjs/intl-displaynames/polyfill.js";
import "@formatjs/intl-displaynames/locale-data/en.js";

const g = globalThis as { crypto?: { getRandomValues?: unknown } };
if (!g.crypto) g.crypto = {};
if (typeof g.crypto.getRandomValues !== "function") {
  g.crypto.getRandomValues = getRandomValues;
}
