import { router } from "expo-router";

import { isRepeatPush } from "./navRepeat";

let last: { key: string; at: number } | undefined;
let installed = false;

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
    return push(href, options);
  }) as typeof router.push;
}
