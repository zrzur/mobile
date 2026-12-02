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

type Method = (href: unknown, options?: unknown) => unknown;

/**
 * One guard for every `router.push` in the app (about 140 places): the same
 * page pushed again within a second is the same tap, not a new page; a chat
 * page also gets its head start. expo-router copies its real methods onto
 * `router` after the first render (and back to stubs when it unmounts) with
 * Object.assign, which would replace a plain wrapper: `push` and `replace`
 * become accessors that keep whatever it sets and hand out the guarded one.
 */
export function installNavGuard() {
  if (installed) return;
  installed = true;
  const target = router as unknown as Record<string, Method>;
  const guard = (name: "push" | "replace", wrap: (real: Method) => Method) => {
    let real: Method = target[name];
    const guarded: Method = (href, options) => wrap(real)(href, options);
    Object.defineProperty(target, name, {
      configurable: true,
      enumerable: true,
      get: () => guarded,
      set: (next: Method) => {
        real = next;
      },
    });
  };
  guard("push", (real) => (href, options) => {
    const key = typeof href === "string" ? href : JSON.stringify(href);
    const now = Date.now();
    if (isRepeatPush(key, now, last)) {
      // each extra tap restarts the window: mashing a row never opens it twice
      last = { key, at: now };
      return;
    }
    last = { key, at: now };
    announce(href);
    const result = real(href, options);
    // taps made while the new page was being drawn arrive only after it, late on a
    // slow phone: the window counts from when the page is drawn, not from the tap
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (last?.key === key) last = { key, at: Date.now() };
      }),
    );
    return result;
  });
  guard("replace", (real) => (href, options) => {
    announce(href);
    return real(href, options);
  });
}
