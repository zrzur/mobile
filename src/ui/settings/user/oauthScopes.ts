import { useLingui } from "@lingui/react/macro";

/**
 * What an OAuth2 scope lets an app do, in plain words (never the scope id),
 * for Connected apps and the consent screen (web: settings/user/oauthScopes.ts).
 * The scopes are the backend's `oauth_scopes::ALL`; one the client does not
 * know yet reads as "Other access".
 */
export function useScopeText() {
  const { t } = useLingui();
  return (scope: string) => {
    switch (scope) {
      case "identify":
        return t`Know your username and avatar`;
      case "servers.read":
        return t`See the names and icons of your servers`;
      case "applications.commands":
        return t`Let its commands be used in the server`;
      case "bot.install":
        return t`Add its bot to a server you manage`;
      default:
        return t`Other access`;
    }
  };
}

/** Readable names of the permission bits an app may ask for (web OAuth.tsx usePermissionNames) */
export function usePermissionNames() {
  const { t } = useLingui();
  return [
    [2 ** 0, t`Manage channels`],
    [2 ** 1, t`Manage server`],
    [2 ** 2, t`Manage permissions`],
    [2 ** 3, t`Manage roles`],
    [2 ** 6, t`Kick members`],
    [2 ** 7, t`Ban members`],
    [2 ** 8, t`Time out members`],
    [2 ** 9, t`Assign roles`],
    [2 ** 11, t`Manage nicknames`],
    [2 ** 20, t`View channels`],
    [2 ** 21, t`Read message history`],
    [2 ** 22, t`Send messages`],
    [2 ** 23, t`Manage messages`],
    [2 ** 24, t`Manage webhooks`],
    [2 ** 26, t`Send embeds`],
    [2 ** 27, t`Upload files`],
    [2 ** 29, t`React`],
    [2 ** 30, t`Connect to voice`],
    [2 ** 31, t`Speak`],
    [2 ** 37, t`Mention everyone`],
  ] as const;
}
