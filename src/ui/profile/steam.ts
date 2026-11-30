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

