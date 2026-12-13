/**
 * Linked accounts on other services (web connections/connectionsApi.ts and
 * serviceConnectionsApi.ts): types, the sign-in return and small rules.
 */

export type ServiceId = "steam" | "twitch" | "github" | "battlenet" | "spotify" | "xbox" | "playstation" | "bluesky";
/** Linked through the service's own sign-in page, in the web's order (Bluesky proves a handle instead) */
export const SERVICES: ServiceId[] = ["steam", "twitch", "github", "battlenet", "spotify", "xbox", "playstation"];
export const SERVICE_NAMES: Record<ServiceId, string> = {
  steam: "Steam",
  twitch: "Twitch",
  github: "GitHub",
  battlenet: "Battle.net",
  spotify: "Spotify",
  xbox: "Xbox",
  playstation: "PlayStation",
  bluesky: "Bluesky",
};
/**
 * Companies in the US without the EU–US Data Privacy Framework: the consent
 * names the transfer (web US_TRANSFER). GitHub and Xbox (Microsoft) are
 * under the Framework; Spotify is in Sweden. Steam and Bluesky say it too.
 */
export const US_TRANSFER: ServiceId[] = ["steam", "twitch", "battlenet", "playstation", "bluesky"];
/** In the EU: the box doesn't name a transfer (web IN_EU) */
export const IN_EU: ServiceId[] = ["spotify"];

/** The consent text version the server expects back (`consent: 3`) */
export const LINKED_CONSENT_VERSION = 3;
export const MAX_SHOWN_REPOS = 6;
export const PRIVACY_URL = "https://zrzur.com/legal/privacy#linked-accounts";

/**
 * Where the service sends people after they sign in there. The server only
 * accepts origins on its `return_origins` list (Revolt.toml
 * `[api.connections.*]`), and sends them back to
 * `<origin>/connections/<service>/return?...`. The app asks with the web
 * app's origin and watches for that address in the sign-in browser.
 */
export const RETURN_ORIGIN = "https://app.zrzur.com";
export const returnUrl = (service: ServiceId) => `${RETURN_ORIGIN}/connections/${service}/return`;

export type LinkedGame = {
  appid: number;
  name: string;
  hours: number;
  achievements_unlocked?: number;
  achievements_total?: number;
  icon_url?: string;
  header_url?: string;
  store_url: string;
};

/** One of the latest unlocked achievements (web LinkedAchievement) */
export type LinkedAchievement = { appid: number; game: string; name: string; description?: string; icon_url?: string; unlocked_on: string };

export type LinkedRepo = { id: number; name: string; description?: string; language?: string; stars: number; url: string };

/** One linked account, Steam or a service (fields each service uses) */
export type LinkedAccount = {
  service: ServiceId;
  display_name: string;
  profile_url: string;
  shown: boolean;
  private?: boolean;
  game_count?: number;
  total_hours?: number;
  games?: LinkedGame[];
  /** newest first */
  achievements?: LinkedAchievement[];
  hidden_titles?: number[];
  live?: boolean;
  live_title?: string;
  repos?: LinkedRepo[];
  shown_repos?: number[];
  expires_at?: number;
  linked_at: number;
  refreshed_at: number;
  refresh_after: number;
  consent_current?: boolean;
};

export type Connection = { available: boolean; account?: LinkedAccount };
export type LinkedAccounts = Partial<Record<ServiceId, Connection>>;

/** `consent_current === false`: the person must agree to the new text */
export const needsConsent = (account: { consent_current?: boolean }) => account.consent_current === false;

/** The query of the address the sign-in browser came back to */
function queryOf(url: string): URLSearchParams {
  const at = url.indexOf("?");
  const hash = url.indexOf("#");
  const end = hash > at && at >= 0 ? hash : url.length;
  return new URLSearchParams(at >= 0 ? url.slice(at + 1, end) : "");
}

/** Steam returns `state` and the `openid.*` answer */
export function steamReturnFields(url: string): { state: string; params: Record<string, string> } {
  const query = queryOf(url);
  const params: Record<string, string> = {};
  for (const [key, value] of query) if (key.startsWith("openid.")) params[key] = value;
  return { state: query.get("state") ?? "", params };
}

/** Twitch, GitHub and Battle.net return `state` and `code`, or `error` */
export function serviceReturnFields(url: string): { state: string; code: string; denied: boolean } {
  const query = queryOf(url);
  return { state: query.get("state") ?? "", code: query.get("code") ?? "", denied: query.has("error") };
}

/** Whole days left until `until` (Battle.net: confirm within n days) */
/**
 * Others see it: shown, not expired, and Twitch and GitHub also wait for the
 * consent in use (web ServiceLinked onProfile). Steam shows while switched on.
 */
export function onProfile(account: { service: ServiceId; shown: boolean; expires_at?: number; consent_current?: boolean }, now: number): boolean {
  if (account.service === "steam") return account.shown;
  const expired = account.expires_at !== undefined && now >= account.expires_at;
  return account.shown && !expired && !(account.service !== "battlenet" && needsConsent(account));
}

export function daysLeft(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 86_400_000));
}

/** Tick or untick a repository; at most six are shown */
export function toggleRepo(shown: number[], id: number, on: boolean): number[] {
  if (!on) return shown.filter((other) => other !== id);
  if (shown.includes(id) || shown.length >= MAX_SHOWN_REPOS) return shown;
  return [...shown, id];
}

/** Tick or untick a Steam game (ticked = shown, so the hidden list loses it) */
export function toggleGame(hidden: number[], appid: number, shown: boolean): number[] {
  return shown ? hidden.filter((id) => id !== appid) : hidden.includes(appid) ? hidden : [...hidden, appid];
}
