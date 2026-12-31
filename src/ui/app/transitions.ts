/**
 * Screen transitions: each kind of screen gets the motion a native app uses.
 *
 *   tab     Messages, Servers (a server's page), Discover: switched
 *           in place with a short cross-fade, never pushed (PhoneTabs and the
 *           rail navigate with replace, so history does not grow).
 *   push    drill-in pages (chat, details, settings, profile, members,
 *           search, threads, forum): the platform's own push ("default": iOS
 *           parallax push with interactive swipe-back, Android's system one).
 *   modal   a task to finish or cancel (add server, new group, forward,
 *           invite): presented from the bottom (iOS card, swipe down to
 *           dismiss; Android slides up).
 *
 * Reduce motion: every kind becomes a short fade. Wide layout (tablet split
 * view): the side menu stays, the right pane cross-fades; modals stay
 * modal (an iPad shows them as a centred card).
 *
 * Appearance → Animations (the editor, ui/kit/motionPresets ROUTE_AREAS):
 * while it is in effect, the pages of a part (channels, settings pages,
 * side panels, a server) take that part's transition (withAreaMotion).
 */
import { Platform } from "react-native";

import { type AreaSettings, screenAnimation } from "@/ui/kit/motionPresets";

export type ScreenKind = "tab" | "push" | "modal";

export type ScreenMotion = {
  animation: "default" | "fade" | "fade_from_bottom" | "none" | "slide_from_bottom" | "ios_from_right";
  animationDuration?: number;
  presentation?: "card" | "modal";
  gestureEnabled?: boolean;
  fullScreenGestureEnabled?: boolean;
};

/** Cross-fade length for tabs and reduced motion (ms; iOS honours it, Android uses its own) */
export const FADE_DURATION = 150;

export function screenMotion(kind: ScreenKind, { reduce, wide, os = Platform.OS }: { reduce: boolean; wide: boolean; os?: string }): ScreenMotion {
  if (kind === "modal") {
    if (reduce) return { animation: "fade", animationDuration: FADE_DURATION, presentation: os === "ios" ? "modal" : "card" };
    // iOS: the system card with swipe-down; Android has no sheet card, so it slides up
    return os === "ios" ? { animation: "default", presentation: "modal", gestureEnabled: true } : { animation: "slide_from_bottom", presentation: "card" };
  }
  if (kind === "tab") return { animation: "fade", animationDuration: FADE_DURATION, gestureEnabled: false };
  if (reduce || wide) return { animation: "fade", animationDuration: FADE_DURATION };
  // Android: the page slides in from the side over the one before (as on iPhone and Discord)
  // instead of the system's fade-and-grow; iOS keeps its own push with swipe-back
  return os === "android" ? { animation: "ios_from_right", gestureEnabled: true } : { animation: "default", gestureEnabled: true };
}

/** Routes in the (app) stack and their kind; anything not listed is a push */
export const SCREEN_KINDS: Record<string, ScreenKind> = {
  home: "tab",
  discover: "tab",
  // a phone: Mentions is a tab like the other three (its tab bar stays);
  // a tablet opens it beside the side menu, with a close X
  notifications: "tab",
  // a phone: Friends is the fourth tab (a tablet opens it in the page pane)
  friends: "tab",
  "server/[id]": "tab",
  "add-server": "modal",
  "new-group": "modal",
  "forward/[messageId]": "modal",
  "invite/[serverId]": "modal",
  "invite-preview/[code]": "modal",
  "bot/[id]": "modal",
  "oauth2/authorize": "modal",
  "qr-sign-in/index": "modal",
  "qr-sign-in/approve": "modal",
  saved: "modal",
  reminders: "modal",
  "team-new": "modal",
  "team-edit/[id]": "modal",
  find: "modal",
  "application-form/[serverId]": "modal",
  "tournament-edit/[serverId]": "modal",
};

/**
 * A page's motion with its part's editor settings on top (undefined: the
 * editor is not in effect, the page keeps its kind's motion). Swipe-back and
 * the tablet's cross-fade stay as they are.
 */
export function withAreaMotion(base: ScreenMotion, settings: AreaSettings | undefined, { wide, os = Platform.OS }: { wide: boolean; os?: string }): ScreenMotion {
  if (!settings || wide) return base;
  const { animation, animationDuration } = screenAnimation(settings, os);
  return { ...base, animation, animationDuration };
}
