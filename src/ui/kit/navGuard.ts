import { router } from "expo-router";

import { chatPageOf, isRepeatPush } from "./navRepeat";

let last: { key: string; at: number } | undefined;
let installed = false;
let chatOpening: ((channelId: string) => void) | undefined;

/**
 * Told the moment a chat page is asked for (push or replace), before its
 * screen mounts: the newest messages are fetched while the page slides in,
 * not after (about a second sooner on a phone).
 */
export function onChatOpening(listener: ((channelId: string) => void) | undefined) {
  chatOpening = listener;
}

function announce(href: unknown) {
  const id = chatPageOf(href);
  if (!id || !chatOpening) return;
  try {
    chatOpening(id);
  } catch {
    // a head start only; the screen loads on its own
  }
}

/**
 * One guard for every `router.push` in the app (about 140 places): the same
 * page pushed again within a second is the same tap, not a new page.
 * Installed once at start, before any screen can push.
 */
export function installNavGuard() {
  if (installed) return;
  installed = true;
  const push = router.push.bind(router);
  (router as { push: typeof router.push }).push = ((href: Parameters<typeof router.push>[0], options?: Parameters<typeof router.push>[1]) => {
    const key = typeof href === "string" ? href : JSON.stringify(href);
    const now = Date.now();
    if (isRepeatPush(key, now, last)) return;
    last = { key, at: now };
    announce(href);
    return push(href, options);
  }) as typeof router.push;
  const replace = router.replace.bind(router);
  (router as { replace: typeof router.replace }).replace = ((href: Parameters<typeof router.replace>[0], options?: Parameters<typeof router.replace>[1]) => {
    announce(href);
    return replace(href, options);
  }) as typeof router.replace;
}
