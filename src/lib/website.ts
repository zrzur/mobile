/**
 * The website (zrzur.com) has every page in seven languages: English at the
 * root, the others under /ar, /de, /es, /fr, /ru and /zh. It does not pick
 * the language itself, so a link the app opens carries the app's language
 * (web: reportPrefix). The web app's own pages (app.zrzur.com) and links
 * that already name a language stay as they are.
 */

const SITE_HOSTS = new Set(["zrzur.com", "www.zrzur.com"]);

/** The website's language folders; the app says zh-Hans where the site says zh */
const SITE_FOLDERS = ["ar", "de", "es", "fr", "ru", "zh"];

/** The website's folder for an app language ("" for English and any other) */
export function siteFolder(locale: string | undefined): string {
  const base = (locale || "en").toLowerCase().split(/[-_]/)[0];
  return SITE_FOLDERS.includes(base) ? `/${base}` : "";
}

/** A website link in the app's language; any other link unchanged */
export function inSiteLanguage(url: string, locale: string | undefined): string {
  const folder = siteFolder(locale);
  if (!folder) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!/^https?:$/.test(parsed.protocol) || !SITE_HOSTS.has(parsed.hostname.toLowerCase())) return url;
  const first = parsed.pathname.split("/")[1]?.toLowerCase() ?? "";
  if (SITE_FOLDERS.includes(first) || first === "en") return url;
  // the home page is the folder itself (zrzur.com/ar), every other page sits under it
  const path = parsed.pathname === "/" ? "" : parsed.pathname;
  return `${parsed.protocol}//${parsed.host}${folder}${path}${parsed.search}${parsed.hash}`;
}
