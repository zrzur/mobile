import { useLingui } from "@lingui/react/macro";
import Constants from "expo-constants";
import { useCallback, useMemo } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { useAuth } from "@/auth/AuthProvider";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { layout, radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { openExternal } from "@/ui/kit/openLink";
import { PressableRow } from "@/ui/kit/Press";
import { Logo } from "@/ui/Logo";
import { coreVersion } from "@/lib/rustCore";

import { ListCategory, ListRow } from "./server/controls";
import { useBillingShown } from "./user/billing";
import { developerPortalUrl, resolveReleaseChannel, serverBuildOf, shortCommit, whatsNewUrl } from "./user/buildInfo";
import { type UserSectionId, userSectionGroups, userSections } from "./userSections";

const SOURCE_CODE_URL = "https://github.com/zrzur";

/** What the build was made from, when the build wrote it in (app config `extra`, or the EXPO_PUBLIC_ variables) */
const extra = (Constants.expoConfig?.extra ?? {}) as { commit?: string; releaseChannel?: string };
const BUILD_COMMIT = shortCommit(extra.commit ?? process.env.EXPO_PUBLIC_GIT_COMMIT);
/** web VITE_RELEASE_CHANNEL: nothing set (a local or internal build) is a beta, like the web */
const RELEASE_CHANNEL = resolveReleaseChannel(extra.releaseChannel ?? process.env.EXPO_PUBLIC_RELEASE_CHANNEL);

/** The row a page lights in the list (pages reached by a tab light their list row) */
export function userListRow(section: string): string {
  if (section === "badges") return "profile";
  if (section === "subscriptions") return "plus";
  if (section === "reports") return "feedback";
  return section;
}

/**
 * The user settings list (web: UserSettings sidebar): Back, the account,
 * the grouped pages, the links and Log out, the versions. On a phone it is
 * the whole screen; in two panes it is the side panel and `selected` is the
 * page shown beside it.
 */
export function UserSettingsList({ onOpen, onBack, selected }: { onOpen: (section: UserSectionId) => void; onBack: () => void; selected?: string }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const { signOut } = useAuth();
  const client = useClient();
  const version = Constants.expoConfig?.version ?? "";
  // the shared Rust core (proposal 0046); null in builds without it
  const core = useMemo(() => coreVersion(), []);

  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  const me = useFields(self, (u) => ({ name: u.displayName ?? u.username, url: u.avatarURL, presence: u.presence }));

  // Zrzur Plus shows only when you hold something to see (web billingShown)
  const billing = useBillingShown(client);

  const config = client.configuration;
  const video = !!config?.features?.limits?.default?.video;
  // web richPresenceEnabled: the server has rich presence on
  const activity = !!(config?.features as { rich_presence?: boolean } | undefined)?.rich_presence;
  const groups = useMemo(() => userSectionGroups(userSections(i18n, { billing, video, activity })), [i18n, billing, video, activity]);
  // the server's own links, else Zrzur's: the stores ask for them inside the app, not only at sign-up
  // the server sends imprint and contact too (the website's footer: Terms, Privacy, Guidelines, Impressum, Contact)
  const links = config?.features?.legal_links as { terms_of_service?: string; privacy_policy?: string; guidelines?: string; imprint?: string; contact?: string } | undefined;
  const legal = {
    terms_of_service: links?.terms_of_service || "https://zrzur.com/legal/terms",
    privacy_policy: links?.privacy_policy || "https://zrzur.com/legal/privacy",
    guidelines: links?.guidelines || "https://zrzur.com/legal/community-guidelines",
    imprint: links?.imprint || "https://zrzur.com/legal/imprint",
    contact: links?.contact || "https://zrzur.com/legal/contact",
  };
  const server = serverBuildOf(config);

  const link = (url: string) => void openExternal(url);
  const menu = selected !== undefined;
  const lit = menu ? userListRow(selected) : undefined;

  return (
    <ScrollView testID="user-settings-list" contentContainerStyle={{ paddingHorizontal: layout.gutter, paddingTop: 12, paddingBottom: menu ? 24 : 48, gap: 16 }}>
      {/* web BackCard + AccountCard: flat rows 4 apart, no box around the account */}
      <View style={{ gap: 4 }}>
        {/* the kit row (pressed tint, haptics, RTL arrow) in the web BackCard's place */}
        <PressableRow
          testID="header-back"
          accessibilityRole="button"
          highlight={palette.navHover}
          delay={0}
          onPress={onBack}
          style={{ minHeight: 48, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <Icon name="arrow-left" size="lg" color={palette.fg2} />
          <AText variant="bodyTight" weight="medium" color={palette.fg2}>
            {t`Back`}
          </AText>
        </PressableRow>

        <PressableRow
          testID="user-section-account"
          accessibilityRole="button"
          accessibilityState={menu ? { selected: lit === "account" } : undefined}
          highlight={palette.navHover}
          delay={0}
          onPress={() => onOpen("account")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            minHeight: 56,
            padding: 8,
            // the avatar on the page gutter, under the Back arrow
            marginHorizontal: -8,
            borderRadius: radius.md,
            backgroundColor: lit === "account" ? palette.navSelected : "transparent",
          }}
        >
          <View style={{ padding: 2 }}>
            <Avatar url={me?.url} name={me?.name} size={36} presence={me?.presence as never} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AText autoDir variant="labelTight" weight="semibold" color={palette.fg} numberOfLines={1}>
              {me?.name ?? ""}
            </AText>
            <AText variant="caption" weight="medium" color={palette.muted} numberOfLines={1}>
              {t`My account`}
            </AText>
          </View>
        </PressableRow>
      </View>

      {groups.map(([title, list]) => (
        <ListCategory key={title} title={title}>
          {list.map((s, i) =>
            s.external ? (
              // web: the Developer Portal row wears the Zrzur mark (BotIcon) and opens the web's portal
              <ListRow
                key={s.id}
                first={i === 0}
                icon={s.icon}
                leading={<Logo size={20} color={palette.iconNeutral} />}
                title={s.title}
                external
                onPress={() => link(developerPortalUrl((config as { app?: string } | undefined)?.app))}
                testID={`user-section-${s.id}`}
              />
            ) : (
              <ListRow key={s.id} first={i === 0} icon={s.icon} title={s.title} testID={`user-section-${s.id}`} selected={menu ? lit === s.id : undefined} onPress={() => onOpen(s.id)} />
            ),
          )}
        </ListCategory>
      ))}

      {/* web: the links, Third-party notices, Advanced and Log out are one card */}
      <ListCategory>
        <ListRow first icon="megaphone" title={t`What's New`} external onPress={() => link(whatsNewUrl(i18n.locale))} testID="user-link-whats-new" />
        <ListRow icon="cpu" title={t`Source code`} external onPress={() => link(SOURCE_CODE_URL)} testID="user-link-source" />
        <ListRow icon="file-text" title={t`Third-party notices`} selected={menu ? lit === "notices" : undefined} onPress={() => onOpen("notices")} testID="user-section-notices" />
        <ListRow icon="flask" title={t`Advanced`} selected={menu ? lit === "advanced" : undefined} onPress={() => onOpen("advanced")} testID="user-section-advanced" />
        <ListRow icon="sign-out" title={t`Log out`} danger onPress={() => void signOut()} testID="settings-logout" />
      </ListCategory>

      {/* web: the version lines, compact (label 12/16, the names bold), Beta beside the app's */}
      <View style={{ paddingHorizontal: 2 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 4 }}>
          <AText variant="caption" weight="medium" color={palette.fg2} selectable>
            <AText variant="caption" weight="bold" color={palette.fg2}>
              {t`Zrzur version:`}
            </AText>{" "}
            <AText variant="caption" weight="medium" color={palette.fg2} style={{ writingDirection: "ltr" }} testID="app-version">
              {BUILD_COMMIT ? `${version} (${BUILD_COMMIT})` : version}
            </AText>
          </AText>
          {RELEASE_CHANNEL === "beta" ? (
            // web ReleaseBadge: a quiet neutral pill, it informs and is no action
            <View
              accessible
              accessibilityRole="text"
              accessibilityLabel={t`Beta version: some things may still change.`}
              testID="release-badge"
              style={{ minHeight: 16, paddingHorizontal: 6, borderRadius: radius.full, borderWidth: 1, borderColor: palette.borderSoft, backgroundColor: palette.field, justifyContent: "center" }}
            >
              <AText variant="micro" weight="semibold" color={palette.fg2} maxFontSizeMultiplier={1}>
                {t`Beta`}
              </AText>
            </View>
          ) : null}
        </View>
        {core ? (
          <AText variant="caption" weight="medium" color={palette.fg2} selectable>
            <AText variant="caption" weight="bold" color={palette.fg2}>
              {t`Core version:`}
            </AText>{" "}
            <AText variant="caption" weight="medium" color={palette.fg2} style={{ writingDirection: "ltr" }} testID="core-version">
              {core}
            </AText>
          </AText>
        ) : null}
        {server ? (
          <Pressable accessibilityRole="link" testID="server-source-link" hitSlop={{ top: 6, bottom: 6 }} onPress={() => link(server.sourceUrl)} style={{ alignSelf: "flex-start" }}>
            <AText variant="caption" weight="medium" color={palette.fg2}>
              <AText variant="caption" weight="bold" color={palette.fg2}>
                {t`Server version:`}
              </AText>{" "}
              <AText variant="caption" weight="medium" color={palette.fg2} style={{ writingDirection: "ltr" }}>
                {server.commit ? `${server.version} (${server.commit.slice(0, 7)})` : server.version}
              </AText>
            </AText>
          </Pressable>
        ) : null}
        {legal ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 6, opacity: 0.5 }}>
            {(
              [
                [legal.terms_of_service, t`Terms`],
                [legal.privacy_policy, t`Privacy`],
                [legal.guidelines, t`Guidelines`],
                [legal.imprint, t`Impressum`],
                [legal.contact, t`Contact`],
              ] as const
            ).map(([url, label]) =>
              url ? (
                <Pressable key={label} accessibilityRole="link" hitSlop={{ top: 6, bottom: 12, left: 3, right: 3 }} onPress={() => link(url)}>
                  <AText variant="caption" weight="medium" color={palette.fg2}>
                    {label}
                  </AText>
                </Pressable>
              ) : null,
            )}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
