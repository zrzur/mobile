/** Steam on a profile, the parts without UI (web linkedGames.ts, profileSize.ts) */

const STEAM_IMAGE = /^https:\/\/(media\.steampowered\.com|cdn\.cloudflare\.steamstatic\.com)\//i;

/** A Steam picture's address through the media proxy, or none (web steamImage) */
export function steamImage(proxy: (url: string) => string | undefined, url: string | undefined) {
  return url && STEAM_IMAGE.test(url) ? proxy(url) : undefined;
}

/** A store page that may be opened: Steam's store, https only (web steamStoreUrl) */
export const steamStoreUrl = (url: string | undefined) => (url && /^https:\/\/store\.steampowered\.com(\/[^\s]*)?$/i.test(url) ? url : undefined);

/** A `YYYY-MM-DD` day in the reader's language, read as a day (web formatDay) */
export function formatDay(day: string, locale: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(date);
  } catch {
    return day;
  }
}

/** Achievements shown in the profile's strip (web achievementsShown, full profile) */
export const ACHIEVEMENTS_SHOWN = 20;


/** A Steam profile page that may be opened: steamcommunity.com, https only (web steamProfileUrl) */
export const steamProfileUrl = (url: string | undefined) => (url && /^https:\/\/steamcommunity\.com(\/[^\s]*)?$/i.test(url) ? url : undefined);

const SERVICE_IMAGE_HOSTS: Record<string, RegExp> = {
  twitch: /^https:\/\/static-cdn\.jtvnw\.net\//i,
  github: /^https:\/\/avatars\.githubusercontent\.com\//i,
  spotify: /^https:\/\/i\.scdn\.co\//i,
  bluesky: /^https:\/\/cdn\.bsky\.app\//i,
};

/** A linked account's picture through the media proxy, or none (web serviceImage) */
export function serviceImage(proxy: (url: string) => string | undefined, service: string, url: string | undefined) {
  const host = SERVICE_IMAGE_HOSTS[service];
  return url && host?.test(url) ? proxy(url) : undefined;
}

/** "Name#1234" as the name and its number (web splitBattleTag) */
export function splitBattleTag(tag: string): { name: string; number: string } {
  const at = tag.lastIndexOf("#");
  return at > 0 ? { name: tag.slice(0, at), number: tag.slice(at) } : { name: tag, number: "" };
}

/** Achievements in the strip: 14 on the card, 20 on the full profile (web achievementsShown) */
export const achievementsShownFor = (size: "card" | "full") => (size === "full" ? 20 : 14);
