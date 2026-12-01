/**
 * The user-settings pages a link may name (web: `/settings/{page}`, as
 * e-mails link to Sessions, My data, Subscriptions or Contact support). The
 * names are the web's page ids; each has a page under `/user-settings/`.
 */
export const USER_SECTIONS: ReadonlySet<string> = new Set([
  "account",
  "profile",
  "privacy",
  "badges",
  "sessions",
  "connections",
  "activity",
  "connected-apps",
  "my-data",
  "plus",
  "subscriptions",
  "support",
  "feedback",
  "reports",
  "voice",
  "appearance",
  "notifications",
  "data",
  "language",
  "advanced",
]);

/**
 * The screen a settings link opens: that page when the phone has it, else
 * the settings list. Only a lower-case name is a page, like the web's
 * `/^\/settings\/([a-z][a-z-]{0,39})\/?$/`.
 */
export function settingsHref(page: string | undefined): string {
  if (page && /^[a-z][a-z-]{0,39}$/.test(page) && USER_SECTIONS.has(page)) return `/user-settings/${page}`;
  return "/settings";
}
