import type { IconName } from "@/ui/Icon";

/** One row of GET /auth/session/all (web sessionList.ts) */
export type ListedSession = { _id: string; name?: string; last_seen?: string };

/** When each session was last used, by id (undefined: never or unreadable) */
export function readLastUsed(sessions: ListedSession[]): Map<string, number | undefined> {
  return new Map(
    sessions.map((session) => {
      const time = session.last_seen ? Date.parse(session.last_seen) : NaN;
      return [session._id, Number.isNaN(time) ? undefined : time];
    }),
  );
}

/** Newest use first; a session never used counts from when it was made */
export function byLastUsed<T extends { id: string; createdAt: number }>(sessions: T[], lastUsed: Map<string, number | undefined>): T[] {
  const time = (s: T) => lastUsed.get(s.id) ?? s.createdAt;
  return [...sessions].sort((a, b) => time(b) - time(a));
}

/** Browser names as people know them; the web's sign-in names hold lower-case ids */
const BROWSERS: Record<string, string> = {
  chrome: "Chrome",
  chromium: "Chromium",
  crios: "Chrome",
  edge: "Edge",
  "edge-chromium": "Edge",
  "edge-ios": "Edge",
  firefox: "Firefox",
  fxios: "Firefox",
  safari: "Safari",
  ios: "Safari",
  "ios-webview": "WebView",
  opera: "Opera",
  "opera-mini": "Opera Mini",
  samsung: "Samsung Internet",
  yandexbrowser: "Yandex",
  vivaldi: "Vivaldi",
  brave: "Brave",
  electron: "Zrzur",
};

const SYSTEMS: Record<string, string> = { "Mac OS": "macOS", "Android OS": "Android", "Chrome OS": "ChromeOS" };

/**
 * The browser and OS in a name the web app made at sign-in, such as "Zrzur
 * for Web (chrome on Mac OS)" in whatever language was in use then (web
 * sessionDevice). A name the person chose comes back undefined.
 */
export function sessionDevice(name: string): { browser: string; os: string } | undefined {
  const found = /\(([a-z][\w-]*) \S+ ([^()]+)\)$/u.exec(name.trim());
  if (!found || name.length > 80) return undefined;
  const id = found[1];
  const os = found[2].trim();
  return { browser: BROWSERS[id.toLowerCase()] ?? id.charAt(0).toUpperCase() + id.slice(1), os: SYSTEMS[os] ?? os };
}

/** The device icon the web picks, judged by the OS alone ("ios-webview" also runs on a Mac) */
export function sessionIcon(name: string | undefined): IconName {
  if (!name) return "question";
  const system = sessionDevice(name)?.os ?? name;
  return /android|i(Pad|Phone)?os|mobile/i.test(system) ? "device-mobile" : "desktop";
}

/** Session names show with their first letter upper-cased */
export function sessionTitle(name: string): string {
  return name ? name.charAt(0).toLocaleUpperCase() + name.slice(1) : name;
}

/** `UnknownUser` from DELETE /auth/session/{id}: already closed */
export const isAlreadyClosed = (error: unknown) => (error as { type?: string } | undefined)?.type === "UnknownUser";

/** `InvalidSession` on logout: already signed out */
export const isAlreadySignedOut = (error: unknown) => (error as { type?: string } | undefined)?.type === "InvalidSession";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400_000],
  ["month", 30 * 86_400_000],
  ["week", 7 * 86_400_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** The largest whole unit for a time `ms` ago (negative = past), like dayjs fromNow */
export function relativeParts(ms: number): { value: number; unit: Intl.RelativeTimeFormatUnit } {
  const abs = Math.abs(ms);
  for (const [unit, size] of UNITS) {
    if (abs >= size) return { value: Math.round(ms / size), unit };
  }
  return { value: 0, unit: "minute" };
}

/** "3 hours ago" in the app language */
export function relativeTime(then: number, now: number, locale: string): string {
  const { value, unit } = relativeParts(then - now);
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(value, unit);
}
