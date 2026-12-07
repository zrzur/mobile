/**
 * What belongs to the signed-in account and has to go at sign-out, from
 * parts of the app the auth code should not import (they pull in the call,
 * the client and more). A part registers its clean-up when it loads; the
 * sign-out (and a session ended elsewhere) runs them all.
 */
const cleanups = new Set<() => void>();

/** Run `forget` at every sign-out from now on */
export function onSignOut(forget: () => void): void {
  cleanups.add(forget);
}

/** Forget everything the registered parts keep for the account (a failing one does not stop the others) */
export function forgetAccountData(): void {
  for (const forget of cleanups) {
    try {
      forget();
    } catch {
      // keep going: the rest still belongs to the account
    }
  }
}
