/**
 * The badge guide's shape and what decides which entries show (web:
 * src/interface/badgeGuide/useBadgeGuide.ts and BadgeGuide.tsx).
 */
export type GuideEntry = {
  id: string;
  /** A name of its own on this page (the time badges as one entry) */
  name?: string;
  /** The published criteria past the badge's shared `earn` line, one sentence each */
  details: string[];
};

export type GuideSection = { id: string; title: string; entries: GuideEntry[] };

/** One badge of `GET /badges/catalogue` (public, no sign-in) */
export type CatalogueBadge = { id: string; bit: number; category: string; tier: number; priority: number; rule: string; retired: boolean };

/** The day the published criteria last changed (shown on the page) */
export const CRITERIA_CHANGED = Date.UTC(2026, 10, 24);

/**
 * The sections as the phone shows them. The guide lists no retired badge,
 * so one the live catalogue says was retired since this text was written
 * goes too (without the catalogue the text alone decides). The Feather
 * badge is about a subscription: the phone shows none of that (owner,
 * 2026-12-02), so it shows only when subscriptions are on the phone.
 */
export function shownSections(sections: GuideSection[], catalogue: CatalogueBadge[] | undefined, subscriptions: boolean): GuideSection[] {
  const retired = new Set((catalogue ?? []).filter((b) => b.retired).map((b) => b.id));
  return sections
    .map((section) => ({ ...section, entries: section.entries.filter((e) => !retired.has(e.id) && (subscriptions || e.id !== "plus")) }))
    .filter((section) => section.entries.length > 0);
}

/** The date the criteria last changed, in the reader's language (the day in UTC) */
export const criteriaChanged = (locale: string) => new Intl.DateTimeFormat(locale || "en", { dateStyle: "long", timeZone: "UTC" }).format(CRITERIA_CHANGED);
