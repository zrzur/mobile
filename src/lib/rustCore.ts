/**
 * Zrzur's shared Rust core (the desktop's `crates/zrzur-ffi`), reached
 * through the `zrzur-core` turbo module that uniffi-bindgen-react-native
 * generates (proposal 0046, phase 3).
 *
 * The core is loaded lazily and only once. A build without the native
 * library (Expo Go, Jest, an old dev client) gets `null` and the app works
 * as before: nothing may depend on the core being there until phase 4.
 */
type Core = typeof import("zrzur-core");

let loaded: Core | null | undefined;

export function rustCore(): Core | null {
  if (loaded === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require("zrzur-core") as Core;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}

/**
 * The core's version number ("0.1.0"), or null when this build has no core.
 * The core reports "zrzur-ffi 0.1.0 (<user agent>)"; only the number is
 * shown, so the line reads the same in right-to-left languages.
 */
export function coreVersion(): string | null {
  try {
    const raw = rustCore()?.coreVersion();
    if (!raw) return null;
    return /^zrzur-ffi (\S+)/.exec(raw)?.[1] ?? raw;
  } catch {
    return null;
  }
}

/**
 * A few pure calls across the bridge with known answers, for development
 * builds: proves the library loaded, strings cross both ways and a 64-bit
 * value comes back as a bigint. Returns the failures (empty = all good),
 * or null when there is no core.
 */
export function coreSelfCheck(): string[] | null {
  const core = rustCore();
  if (!core) return null;
  const failures: string[] = [];
  const check = (name: string, run: () => boolean) => {
    try {
      if (!run()) failures.push(name);
    } catch (e) {
      failures.push(`${name}: ${String(e)}`);
    }
  };
  check("version", () => core.coreVersion().length > 0);
  check("markdown", () => core.markdownToPlainText("**bold** and _مرحبا_").includes("مرحبا"));
  check("permission", () => typeof core.permissionValue("SendMessage") === "bigint");
  check("has-permission", () => core.hasPermission(core.permissionValue("SendMessage"), "SendMessage"));
  check("locales", () => core.availableLocales().some((l) => l.code === "ar"));
  return failures;
}
