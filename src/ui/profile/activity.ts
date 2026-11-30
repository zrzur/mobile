/**
 * Rich presence, the parts without UI (web activity/activityText.ts) and
 * where the phone keeps it. The SDK this app ships (2.1.0 from npm) drops
 * `activities` from users, so they are read off the gateway's own events:
 * `Ready` (every user it sends) and `UserUpdate` (`data.activities`).
 */
import type { Client } from "@zrzur/sdk/solid";

export type ActivityKind = "Playing" | "Listening" | "Watching" | "Streaming" | "Competing" | "Using";
export type ActivitySource = "Rpc" | "Desktop" | "Steam";

/** One activity as the API sends it */
export type Activity = {
  source: ActivitySource;
  type: ActivityKind;
  name: string;
  details?: string | null;
  state?: string | null;
  started_at?: string | null;
  ends_at?: string | null;
  application_id?: string | null;
  large_image?: string | null;
  large_text?: string | null;
  small_image?: string | null;
  small_text?: string | null;
  buttons?: { label: string; url: string }[];
};

const ORDER: ActivitySource[] = ["Rpc", "Desktop", "Steam"];

/**
 * What to show: the main activity first (an app's own report, then what the
 * desktop saw, then Steam), one entry per name.
 */
export function shownActivities(activities: readonly Activity[] | undefined): Activity[] {
  const sorted = [...(activities ?? [])].filter((a) => a && typeof a.name === "string").sort((a, b) => ORDER.indexOf(a.source) - ORDER.indexOf(b.source));
  const seen = new Set<string>();
  return sorted.filter((activity) => {
    const key = activity.name.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * When an activity began (or ends), in the reader's words: "12 minutes
 * ago", "in 3 minutes". Undefined without a time, or for an end already past.
 */
export function relativeTime(iso: string | null | undefined, now: number, locale: string, future = false): string | undefined {
  if (!iso) return undefined;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return undefined;
  let seconds = Math.round((at - now) / 1000);
  if (future) {
    if (seconds <= 0) return undefined;
  } else {
    seconds = Math.min(0, seconds);
  }
  const size = Math.abs(seconds);
  const [value, unit]: [number, Intl.RelativeTimeFormatUnit] =
    size < 60 ? [seconds, "second"] : size < 3600 ? [Math.trunc(seconds / 60), "minute"] : size < 86400 ? [Math.trunc(seconds / 3600), "hour"] : [Math.trunc(seconds / 86400), "day"];
  try {
    return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(value, unit);
  } catch {
    return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(value, unit);
  }
}

const originOf = (url: string) => /^(https?):\/\/([^/?#@\s]+)(?:[/?#]|$)/i.exec(url);

/** A picture loads only from Zrzur's own file server or proxy (web ownPicture) */
export function ownPicture(url: string | null | undefined, hosts: (string | undefined)[]): string | undefined {
  if (!url) return undefined;
  const at = originOf(url);
  if (!at) return undefined;
  for (const host of hosts) {
    const own = host ? originOf(host) : null;
    if (own && own[1].toLowerCase() === at[1].toLowerCase() && own[2].toLowerCase() === at[2].toLowerCase()) return url;
  }
  return undefined;
}

/** A button link that may be opened: `https://`, no user info (web safeButtonUrl) */
export function safeButtonUrl(url: string): string | undefined {
  const at = /^https:\/\/([^/?#\s]+)/i.exec(url);
  return at && !at[1].includes("@") && !/\s/.test(url) ? url : undefined;
}

/** The official page of a program the desktop app saw (web pageLink) */
export function pageLink(activity: Activity): { url: string; host: string } | undefined {
  if (activity.source !== "Desktop") return undefined;
  const first = activity.buttons?.[0];
  const url = first ? safeButtonUrl(first.url) : undefined;
  if (!url) return undefined;
  const host = /^https:\/\/([^/?#:\s]+)/i.exec(url)![1].toLowerCase().replace(/^www\./, "");
  return { url, host };
}

/** The first letter or digit of a name, for a tile without a picture */
export function tileLetter(name: string): string {
  for (const char of name) if (/[\p{L}\p{N}]/u.test(char)) return char.toLocaleUpperCase().slice(0, 1);
  return "?";
}

// ---------- the store ----------

const known = new Map<string, Activity[]>();
const listeners = new Set<() => void>();
let version = 0;

function put(id: unknown, activities: unknown) {
  if (typeof id !== "string" || !Array.isArray(activities)) return false;
  if (activities.length) known.set(id, activities as Activity[]);
  else if (!known.delete(id)) return false;
  return true;
}

/** Read one gateway event; true when an activity changed */
export function readActivityEvent(event: unknown): boolean {
  const e = event as { type?: string; users?: { _id?: string; activities?: unknown }[]; id?: string; data?: { activities?: unknown } } | null;
  if (!e || typeof e !== "object") return false;
  if (e.type === "Ready" && Array.isArray(e.users)) {
    known.clear();
    for (const user of e.users) put(user?._id, user?.activities ?? []);
    return true;
  }
  if (e.type === "UserUpdate" && e.data && "activities" in e.data) return put(e.id, e.data.activities ?? []);
  return false;
}

const attached = new WeakSet<object>();

/** Listen for activities on a client, once; call as early as the client exists */
export function attachActivities(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const events = client.events as unknown as { on: (name: "event", listener: (event: unknown) => void) => void };
  events.on("event", (event) => {
    if (!readActivityEvent(event)) return;
    version++;
    for (const listener of listeners) listener();
  });
}

export const activityStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  version: () => version,
  get: (userId: string) => known.get(userId),
};

/** Tests only */
export function resetActivities() {
  known.clear();
  version = 0;
}
