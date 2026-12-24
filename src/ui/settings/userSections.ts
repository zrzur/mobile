import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { IconName } from "@/ui/Icon";
import { ON_PHONE } from "@/ui/phoneScope";

/** User settings pages, grouped like the web (UserSettings.tsx) */
export type UserSectionId =
  | "account"
  | "profile"
  | "privacy"
  | "badges"
  | "sessions"
  | "connections"
  | "connected-apps"
  | "my-data"
  | "plus"
  | "subscriptions"
  | "support"
  | "feedback"
  | "reports"
  | "voice"
  | "appearance"
  | "notifications"
  | "data"
  | "language"
  | "activity"
  | "developers"
  | "notices"
  | "advanced";

export type UserSection = {
  id: UserSectionId;
  title: string;
  icon: IconName;
  category: string;
  /** reached by link or tab only, never a row (web `hidden`) */
  hidden?: boolean;
  /** opens a page outside the app (web: a row with `onClick`/`href`) */
  external?: boolean;
};

export type UserSectionGates = {
  /** the server offers Feather (GET /billing/plans → available) */
  billing: boolean;
  /** the instance allows video (features.limits.default.video) */
  video: boolean;
  /** the server has rich presence on (web `richPresenceEnabled`: features.rich_presence) */
  activity?: boolean;
};

/**
 * Feathers and Zrzur Plus stay on the phone, bought through the stores
 * (K44, K45, 2026-12-17): the row shows where billing applies, as the You
 * sheet already does. (Before, 2026-12-02: website only.)
 */
export const FEATHER_ON_PHONE = true;

/**
 * Every user settings page in web order (UserSettings.tsx `list`). Left out
 * on the phone, as the web leaves them out there: Trust & Safety (staff
 * tools are off), Keyboard shortcuts (hidden on a touch phone), Desktop.
 * The last card's pages (Third-party notices, Advanced) are no group rows:
 * the list draws that card itself, so they are `hidden` here.
 */
export function userSections(i18n: I18n, gates: UserSectionGates): UserSection[] {
  const user = i18n._(msg`User settings`);
  const subscriptions = i18n._(msg`Subscriptions`);
  const help = i18n._(msg`Help & safety`);
  const client = i18n._(msg`Client settings`);
  const profile = i18n._(msg`Profile`);
  const feather = i18n._(msg`Zrzur Feather`);
  const feedback = i18n._(msg`Feedback & reports`);
  const out: UserSection[] = [
    { id: "account", title: i18n._(msg`My account`), icon: "user-circle", category: user, hidden: true },
    { id: "profile", title: profile, icon: "user-circle", category: user },
    { id: "badges", title: profile, icon: "medal", category: user, hidden: true },
    // who can reach you and who sees what of you (web: between Profile and Sessions)
    { id: "privacy", title: i18n._(msg`Privacy`), icon: "lock-simple", category: user },
    { id: "sessions", title: i18n._(msg`Sessions`), icon: "shield-check", category: user },
    // linked accounts: a link, never a game (Activity is next to it)
    { id: "connections", title: i18n._(msg`Connections`), icon: "link", category: user },
    // Activity (game and app detection) works only in the desktop app: not on the phone (owner, 2026-12-02)
    { id: "activity", title: i18n._(msg`Activity`), icon: "waveform", category: user, hidden: true },
    { id: "connected-apps", title: i18n._(msg`Connected apps`), icon: "key", category: user },
    // a data export is a big download, for a computer (K44)
    { id: "my-data", title: i18n._(msg`My data`), icon: "download-simple", category: user, hidden: !ON_PHONE.myDataExport },
  ];
  if (gates.billing && FEATHER_ON_PHONE) {
    out.push(
      { id: "plus", title: feather, icon: "seal", category: subscriptions },
      { id: "subscriptions", title: feather, icon: "seal", category: subscriptions, hidden: true },
    );
  }
  out.push(
    // the Developer Portal (making bots) is a computer tool: not on the phone (owner, 2026-12-02)
    { id: "support", title: i18n._(msg`Contact support`), icon: "headset", category: help },
    { id: "feedback", title: feedback, icon: "note-pencil", category: help },
    { id: "reports", title: feedback, icon: "note-pencil", category: help, hidden: true },
    { id: "voice", title: gates.video ? i18n._(msg`Voice & Video`) : i18n._(msg`Voice`), icon: "microphone", category: client },
    { id: "appearance", title: i18n._(msg`Appearance`), icon: "palette", category: client },
    { id: "notifications", title: i18n._(msg`Notifications`), icon: "bell", category: client },
    { id: "data", title: i18n._(msg`Save data`), icon: "cloud-arrow-down", category: client },
    { id: "language", title: i18n._(msg`Language`), icon: "globe", category: client },
    // the last card, drawn by the list with What's New, Source code and Log out
    { id: "notices", title: i18n._(msg`Third-party notices`), icon: "file-text", category: "", hidden: true },
    { id: "advanced", title: i18n._(msg`Advanced`), icon: "flask", category: "", hidden: true },
  );
  return out;
}

/** The rows of the list, grouped by category in order */
export function userSectionGroups(sections: UserSection[]): [string, UserSection[]][] {
  const map = new Map<string, UserSection[]>();
  for (const s of sections) {
    if (s.hidden) continue;
    map.set(s.category, [...(map.get(s.category) ?? []), s]);
  }
  return [...map.entries()];
}

/** Whether a page id may open (a hidden Feather page needs billing too) */
export function userSectionAllowed(sections: UserSection[], id: string): boolean {
  return sections.some((s) => s.id === id);
}
