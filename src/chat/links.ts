/**
 * Links in messages (web: markdown/plugins/anchors.tsx, modals/LinkWarning,
 * stores/LinkSafety): Zrzur's own links open inside the app, every other
 * link asks first unless the reader trusted its site.
 */

import { linkHref, parseDeepLink } from "@/notifications/links";
import { startOf } from "@/ui/botdm/botLinks";
import { consentHref } from "@/ui/settings/oauth";
import { settingsHref } from "@/ui/settings/user/userSections";
import { RE_GIFT_CODE } from "./rich/ownLink";

/** Hosts that are Zrzur itself: their links stay in the app */
const OWN_HOSTS = new Set(["zrzur.com", "app.zrzur.com", "beta.zrzur.com", "www.zrzur.com"]);

const ID = "[0-9A-Z]{26}";

export type OwnLink =
  | { kind: "channel"; channelId: string; messageId?: string; serverId?: string }
  | { kind: "server"; serverId: string }
  | { kind: "invite"; code: string }
  | { kind: "other" };

export function parseUrl(href: string): URL | undefined {
  try {
    return new URL(href);
  } catch {
    return undefined;
  }
}

/** Is this one of Zrzur's own addresses? */
export function isOwnHost(host: string) {
  return OWN_HOSTS.has(host.toLowerCase());
}

/** What an own link points at */
export function parseOwnPath(pathname: string): OwnLink {
  const path = pathname.replace(/\/+$/, "");
  let m = new RegExp(`^/server/(${ID})/channel/(${ID})(?:/(${ID}))?$`).exec(path);
  if (m) return { kind: "channel", serverId: m[1], channelId: m[2], messageId: m[3] };
  m = new RegExp(`^/channel/(${ID})(?:/(${ID}))?$`).exec(path);
  if (m) return { kind: "channel", channelId: m[1], messageId: m[2] };
  m = new RegExp(`^/server/(${ID})$`).exec(path);
  if (m) return { kind: "server", serverId: m[1] };
  m = /^\/(?:invite|i)\/([A-Za-z0-9-]{2,64})$/.exec(path);
  if (m) return { kind: "invite", code: m[1] };
  return { kind: "other" };
}

/** Only web addresses may be opened */
export function isOpenable(url: URL) {
  return url.protocol === "https:" || url.protocol === "http:";
}

/**
 * How closely a link must be read (web LinkWarning "scrutiny"):
 * 0 the text is the address, 1 the text is something else, 2 the text is a
 * different address (a disguised link).
 */
export function scrutiny(url: URL, display: string | undefined): 0 | 1 | 2 {
  if (!display || display === url.toString() || display === url.href.replace(/\/$/, "")) return 0;
  const shown = parseUrl(display);
  if (!shown) return 1;
  return shown.toString() === url.toString() ? 1 : 2;
}

/** Plain http: no encryption */
export const insecure = (url: URL) => url.protocol === "http:";

/** A look-alike (punycode) domain */
export const lookalike = (url: URL) => url.hostname.split(".").some((part) => part.startsWith("xn--"));

/** Whether "Continue" needs the "I understand" tick first */
export function needsConsent(url: URL, display: string | undefined) {
  return scrutiny(url, display) === 2 || insecure(url) || lookalike(url);
}

/** Whether "Don't ask me again" may be offered (never for risky sites) */
export function canTrust(url: URL, display: string | undefined) {
  return scrutiny(url, display) === 0 && !insecure(url) && !lookalike(url) && url.origin !== "null";
}

/** Keep only well-formed origins */
export function cleanOrigins(list: unknown): string[] {
  return Array.isArray(list) ? list.filter((o): o is string => typeof o === "string" && /^https?:\/\/[^/]+$/.test(o)) : [];
}

/* ---------- own links opening in the app (web 11-28 ownLink.ts, 11-29 settings links) ---------- */

/** Zrzur's own web apps, where any page is a page of this app too */
const APP_LINK_HOSTS = new Set(["zrzur.com", "app.zrzur.com", "beta.zrzur.com"]);
/** The short domain of invite and bot links */
const SHORT_HOST = "zrzur.cc";

/** Host without a leading `www.` or a trailing dot, lower case */
function plainHost(host: string): string {
  return host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
}

/**
 * The few pages the shared link reader leaves out, as this app opens them:
 * - `/settings/{page}` (e-mails link to Sessions, My data…): that page
 * - `/discover/bots/{id}`: the bot's own page
 * - `/gift/{code}`: the gift's card, with Redeem
 * - bot links with `?start` (`/bot/{id}`, `/b/{id}`, zrzur.cc/b/{id}): the
 *   conversation with the bot, Start waiting with the link's payload
 * - `/oauth2/authorize?…` ("Sign in with Zrzur"): the consent screen, with
 *   the link's query as it came; `/oauth2/authorized` (old links to the
 *   authorized apps page): Connected apps (web OAuth.tsx)
 * Undefined for any other path.
 */
export function specialAppPath(pathname: string, query: URLSearchParams, short = false): string | undefined {
  const segments = pathname.split("/").filter(Boolean);
  const [first, second, third] = segments;
  if (!short && first === "settings" && segments.length === 2) return settingsHref(second);
  if (!short && first === "oauth2" && segments.length === 2) {
    if (second === "authorize") return consentHref(query);
    if (second === "authorized") return settingsHref("connected-apps");
  }
  // QR sign-in on a computer (proposal 0058 D2): any such link opens the
  // scanner and drops its code; only a scan inside the app reaches approval
  if (first === "qr-sign-in") return QR_SCANNER_HREF;
  if (!short && first === "gift" && second && RE_GIFT_CODE.test(second) && segments.length === 2) return `/gift/${second}`;
  if (!short && first === "discover" && second === "bots" && third && RE_BOT_ID.test(third) && segments.length === 3) return `/discover/bots/${third}`;
  if ((first === "bot" || first === "b") && second && RE_BOT_ID.test(second) && segments.length === 2) {
    const start = startOf(query);
    if (start) return start.payload ? `/bot/${second}?start=${start.payload}` : `/bot/${second}?start=`;
  }
  return undefined;
}

const RE_BOT_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** The QR sign-in scanner: where every QR sign-in link lands (never the approval) */
export const QR_SCANNER_HREF = "/qr-sign-in";

/** What opening an address does: a page of this app, or our own site without the warning */
export type OwnTarget = { kind: "app"; href: string } | { kind: "site" };

/**
 * Where one of our links leads (web: ownLink inAppPath and isOwnDomain).
 * Invite and bot links in every form, and the pages of app/beta.zrzur.com,
 * open here. Any other https address on zrzur.com or a subdomain (the
 * website, docs, the CDN) opens in the browser without the warning. Other
 * zrzur.cc paths are not ours to vouch for: undefined, they keep the
 * warning, like any other site.
 */
export function ownLinkTarget(href: string): OwnTarget | undefined {
  const url = parseUrl(href);
  if (!url || url.username || url.password || url.protocol !== "https:") return undefined;
  const host = plainHost(url.hostname);
  const short = host === SHORT_HOST;
  if (short || APP_LINK_HOSTS.has(host) || host === "designs.zrzur.com") {
    const special = host === "designs.zrzur.com" ? undefined : specialAppPath(url.pathname, url.searchParams, short);
    if (special) return { kind: "app", href: special };
    // the shared reader knows app.zrzur.com; beta and the bare domain are the same app
    const read = short || host === "designs.zrzur.com" ? url.toString() : `${url.pathname}${url.search}`;
    const link = parseDeepLink(read);
    if (link && link.kind !== "verify" && link.kind !== "reset" && link.kind !== "delete" && link.kind !== "confirm-change") {
      return { kind: "app", href: linkHref(link) };
    }
  }
  if (host === "zrzur.com" || host.endsWith(".zrzur.com")) return { kind: "site" };
  return undefined;
}

/**
 * `+native-intent`: the in-app path for the special pages above, from any
 * address the system opens the app with (`/…`, `zrzur://…`, `https://…`).
 * Undefined leaves the address to the shared reader (notifications/links).
 */
export function specialSystemPath(path: string): string | undefined {
  const trimmed = path.trim();
  if (/^https:\/\//i.test(trimmed)) {
    const url = parseUrl(trimmed);
    if (!url) return undefined;
    const host = plainHost(url.hostname);
    if (host === SHORT_HOST) return specialAppPath(url.pathname, url.searchParams, true);
    return APP_LINK_HOSTS.has(host) ? specialAppPath(url.pathname, url.searchParams) : undefined;
  }
  const scheme = /^zrzur:\/\/\/?(.*)$/i.exec(trimmed);
  const rest = scheme ? `/${scheme[1]}` : trimmed.startsWith("/") ? trimmed : undefined;
  if (!rest) return undefined;
  const [front, search = ""] = rest.split("#")[0].split("?");
  return specialAppPath(front, new URLSearchParams(search));
}
