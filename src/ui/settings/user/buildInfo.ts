/**
 * The running build, for the version lines under the settings list (web
 * common/lib/buildInfo.ts and env.ts `resolveReleaseChannel`).
 */

/**
 * The web's rule for the release channel: "beta" shows the quiet Beta
 * label; anything else set is a stable release; nothing set (a local or
 * internal build) counts as a beta.
 */
export function resolveReleaseChannel(value: string | null | undefined): "beta" | "stable" {
  const channel = value?.trim().toLowerCase();
  return !channel || channel === "beta" ? "beta" : "stable";
}

/** The first 7 characters of a real commit hash, else empty */
export function shortCommit(commit: string | null | undefined): string {
  return /^[0-9a-f]{7,64}$/i.test(commit ?? "") ? (commit as string).slice(0, 7) : "";
}

/** What the API root says about the running server (commit is optional), as the web's `serverBuildOf` */
export function serverBuildOf(raw: unknown): { version: string; commit: string; sourceUrl: string } | null {
  const config = raw as { zrzur?: string; commit?: string } | null | undefined;
  if (!config?.zrzur) return null;
  const commit = /^[0-9a-f]{7,64}$/i.test(config.commit ?? "") ? (config.commit as string) : "";
  return {
    version: config.zrzur,
    commit,
    sourceUrl: commit ? `https://github.com/zrzur/backend/tree/${commit}` : "https://github.com/zrzur/backend",
  };
}

/** The website's blog languages besides English (zrzur.com/<lang>/blog) */
const BLOG_LANGUAGES = ["ar", "de", "fr", "es", "ru", "zh"];

/** Where "What's New" leads (web whatsNew.ts): the blog, in the app's language when the website has it */
export function whatsNewUrl(lang?: string): string {
  const base = (lang || "en").toLowerCase().split(/[-_]/)[0];
  return `https://zrzur.com${BLOG_LANGUAGES.includes(base) ? `/${base}` : ""}/blog`;
}

/** The web app's Developer Portal (web: Settings → Developers navigates to /developers) */
export function developerPortalUrl(app: string | null | undefined): string {
  const origin = (app && /^https:\/\//.test(app) ? app : "https://app.zrzur.com").replace(/\/+$/, "");
  return `${origin}/developers`;
}
