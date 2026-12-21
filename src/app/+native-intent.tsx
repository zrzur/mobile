import { QR_SCANNER_HREF, specialSystemPath } from "@/chat/links";
import { needsAccount, parseDeepLink, systemPath } from "@/notifications/links";
import { rememberLink } from "@/notifications/pending";

/**
 * Links the system opens the app with:
 * - `zrzur://verify/<code>`, `zrzur://reset/<token>` and the web app's
 *   `https://app.zrzur.com/login/verify/<code>`, `/login/reset/<token>`,
 *   `/login/delete/<token>` and `/login/confirm-change/<token>` open the
 *   matching signed-out screens;
 * - invites (`https://zrzur.cc/<code>`, `…/invite/<code>`, `zrzur://invite/<code>`)
 *   open the invite's preview card; bots (`zrzur.cc/b/<id>`, `/bot/<id>`) the
 *   add-bot page; events (`/e/<path>`, `/e/join/<code>`) their page; listed
 *   servers (`/discover/<link>`) their Discover page;
 * - channels and messages (`/server/<s>/channel/<c>/<m>`, `/channel/<c>/<m>`),
 *   servers and profiles (`/friends?profile=<user>`) open their screens;
 * - a settings page by name (`/settings/sessions`) opens that page, a bot's
 *   Discover page (`/discover/bots/<id>`) the bot's own page, and a bot link
 *   with `?start` the conversation with the bot (chat/links specialSystemPath);
 * - "Sign in with Zrzur" (`/oauth2/authorize?…`) opens the consent screen,
 *   and `/oauth2/authorized` Connected apps;
 * - QR sign-in links (`zrzur://qr-sign-in…`, any form) open the scanner only,
 *   without their code (proposal 0058 D2).
 *
 * A link for a signed-in screen is also kept, so it still opens after the
 * person signs in (the root layout sends a signed-out person to sign in).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const special = specialSystemPath(path);
  if (special) {
    // every one of these needs an account; a QR sign-in link is never kept
    // across a sign-in (it only opens the scanner anyway)
    if (special !== QR_SCANNER_HREF) rememberLink(special);
    return special;
  }
  const href = systemPath(path);
  const link = parseDeepLink(path);
  if (link && needsAccount(link)) rememberLink(href);
  return href;
}
