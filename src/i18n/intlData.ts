import type { Locale } from "./locale";

/**
 * Intl polyfill locale data for one app language (src/polyfills.ts installs
 * the polyfills and English). Each language's data is about 200 KB of object
 * literals, so it is required only when that language is activated, not at
 * start for all seven. Each require is a no-op where the device's own Intl is
 * used (the data files only register with a polyfill that is installed).
 * Static paths in a switch: Metro bundles every file but runs one only when
 * its case is reached.
 */
const loaded = new Set<Locale>(["en"]);

export function loadIntlData(locale: Locale) {
  if (loaded.has(locale)) return;
  loaded.add(locale);
  /* eslint-disable @typescript-eslint/no-require-imports */
  switch (locale) {
    case "ar":
      require("@formatjs/intl-pluralrules/locale-data/ar.js");
      require("@formatjs/intl-numberformat/locale-data/ar.js");
      require("@formatjs/intl-relativetimeformat/locale-data/ar.js");
      require("@formatjs/intl-listformat/locale-data/ar.js");
      require("@formatjs/intl-displaynames/locale-data/ar.js");
      break;
    case "de":
      require("@formatjs/intl-pluralrules/locale-data/de.js");
      require("@formatjs/intl-numberformat/locale-data/de.js");
      require("@formatjs/intl-relativetimeformat/locale-data/de.js");
      require("@formatjs/intl-listformat/locale-data/de.js");
      require("@formatjs/intl-displaynames/locale-data/de.js");
      break;
    case "es":
      require("@formatjs/intl-pluralrules/locale-data/es.js");
      require("@formatjs/intl-numberformat/locale-data/es.js");
      require("@formatjs/intl-relativetimeformat/locale-data/es.js");
      require("@formatjs/intl-listformat/locale-data/es.js");
      require("@formatjs/intl-displaynames/locale-data/es.js");
      break;
    case "fr":
      require("@formatjs/intl-pluralrules/locale-data/fr.js");
      require("@formatjs/intl-numberformat/locale-data/fr.js");
      require("@formatjs/intl-relativetimeformat/locale-data/fr.js");
      require("@formatjs/intl-listformat/locale-data/fr.js");
      require("@formatjs/intl-displaynames/locale-data/fr.js");
      break;
    case "ru":
      require("@formatjs/intl-pluralrules/locale-data/ru.js");
      require("@formatjs/intl-numberformat/locale-data/ru.js");
      require("@formatjs/intl-relativetimeformat/locale-data/ru.js");
      require("@formatjs/intl-listformat/locale-data/ru.js");
      require("@formatjs/intl-displaynames/locale-data/ru.js");
      break;
    case "zh-Hans":
      require("@formatjs/intl-pluralrules/locale-data/zh.js");
      require("@formatjs/intl-numberformat/locale-data/zh.js");
      require("@formatjs/intl-numberformat/locale-data/zh-Hans.js");
      require("@formatjs/intl-relativetimeformat/locale-data/zh.js");
      require("@formatjs/intl-relativetimeformat/locale-data/zh-Hans.js");
      require("@formatjs/intl-listformat/locale-data/zh.js");
      require("@formatjs/intl-listformat/locale-data/zh-Hans.js");
      require("@formatjs/intl-displaynames/locale-data/zh.js");
      require("@formatjs/intl-displaynames/locale-data/zh-Hans.js");
      break;
  }
  /* eslint-enable @typescript-eslint/no-require-imports */
}
