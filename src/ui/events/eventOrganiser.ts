/**
 * What an organiser's tools work out (web: EventShare, EventStats and the
 * clash warning of ServerEventEditor): links, the numbers, clashes.
 */
import type { EventPlace, EventStats, ServerEvent } from "./types";

/** An invitation link (web eventLinks invitationLink): `<base>/e/join/<code>` */
export const invitationLink = (base: string, code: string) => `${base.replace(/\/$/, "")}/e/join/${code}`;

/** An event has at most this many invitation links (the server's limit) */
export const MAX_INVITATIONS = 10;

/** "How many people" an invitation link is for; 0 is no limit (web EventShare) */
export const INVITATION_USES = [0, 1, 5, 10, 25, 50] as const;

/** "Works for", in seconds; 0 is until the event (web EventShare) */
export const INVITATION_EXPIRES = [0, 3600, 86400, 604800] as const;

/** The body of a new invitation link: no limit and "until the event" are left out */
export function invitationBody(uses: number, expires: number): { max_uses?: number; expires_in?: number } {
  return { max_uses: uses || undefined, expires_in: expires || undefined };
}

/** The share link's name as typed, else the one it has (web typedName) */
export const typedLinkName = (typed: string | undefined, link: ServerEvent["link"]) => typed ?? link?.name ?? "";

/** The query for events at the same time and place (web ServerEventEditor clashes) */
export function clashQuery(start: Date | undefined, end: Date | undefined, place: EventPlace | undefined, exclude?: string) {
  if (!start || !place) return undefined;
  return {
    starts_at: start.toISOString(),
    ends_at: end?.toISOString(),
    channel: place.type === "External" ? undefined : place.channel,
    location: place.type === "External" ? place.location : undefined,
    exclude,
  };
}

/** The first three clashing events by title, for the warning */
export const clashNames = (events: Pick<ServerEvent, "title">[]) =>
  events
    .slice(0, 3)
    .map((e) => e.title)
    .join(", ");

/**
 * The numbers as the stats rows show them (web EventStats): every answer,
 * how full it is in percent, and the last 14 days of answers with the
 * busiest day as the full bar.
 */
export function statsView(stats: EventStats) {
  const counts = stats.counts;
  const answered = counts.going + counts.maybe + counts.not_going + (counts.waiting ?? 0);
  const fill = stats.capacity ? Math.round((counts.going / stats.capacity) * 100) : undefined;
  const days = stats.registrations.slice(-14).map((day) => ({ ...day, total: day.going + day.maybe + day.not_going }));
  const most = Math.max(1, ...days.map((day) => day.total));
  return { answered, fill, days, most };
}

/** How wide a day's bar is, in percent: never thinner than a sliver */
export const dayBarWidth = (total: number, most: number) => Math.max(4, (total / most) * 100);

/** A day of the numbers as "12 Nov" (web dayLabel): the day is a date, not a moment */
export function dayLabel(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale || "en", { numberingSystem: "latn", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}
