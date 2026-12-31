import { Trans, useLingui } from "@lingui/react/macro";
import { ApiError } from "@zrzur/sdk";
import { type API, File as SdkFile } from "@zrzur/sdk/solid";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Linking, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { MessageContent } from "@/chat/MessageContent";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AuthButton, BackButton, ErrorBox } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { DateText } from "@/ui/discover/DateText";
import { ulidTime } from "@/ui/discover/logic";
import { AText, Card, Divider, Icon, type IconName, KeyboardFooter, ScreenHeader, Skeleton } from "@/ui/kit";
import { BotLabel } from "@/ui/profile/parts";
import { authorizeBody, type LinkParams, linkValue, permissionList, previewQuery, redirectHost } from "@/ui/settings/oauth";
import { PickerSheet, SelectField } from "@/ui/kit/Select";
import { usePermissionNames, useScopeText } from "@/ui/settings/user/oauthScopes";

type Preview = API.AuthorizationPreview;

/** Leave the screen: back where the link was opened, else home */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

/** One line of a list in the panel: an icon in its slot, then the words */
/** One line of the consent card; "dot" = a granted item, a small coloured dot (no check marks) */
function Line({ icon, color, small, children }: { icon: IconName | "dot"; color: string; small?: boolean; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: small ? 8 : 10 }}>
      {icon === "dot" ? (
        <View style={{ width: 20, alignItems: "center" }}>
          <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: color }} />
        </View>
      ) : (
        <Icon name={icon} size={small ? "md" : "menu"} color={color} />
      )}
      <AText variant={small ? "caption" : "label"} color={small ? palette.muted : palette.fg} style={{ flexShrink: 1 }}>
        {children}
      </AText>
    </View>
  );
}

/**
 * "Sign in with Zrzur" (web: src/interface/OAuth.tsx Consent): who asks,
 * what it may do, the server for a bot, then Cancel or Authorize. Both
 * answers go to the server, which hands back the app's registered redirect.
 * The same parts and order as adding a bot (bot/[id].tsx).
 */
export default function OAuthConsent() {
  const params = useLocalSearchParams() as LinkParams;
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const scopeText = useScopeText();
  const permissionNames = usePermissionNames();

  const query = useMemo(() => previewQuery(params), [params]);
  const key = JSON.stringify(query);
  const [fetched, setFetched] = useState<{ key: string; preview?: Preview; failure?: string }>();
  const [server, setServer] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    client.api
      .get("/oauth2/authorize", JSON.parse(key) as typeof query)
      .then((preview) => alive && setFetched({ key, preview }))
      .catch((err) => {
        if (!alive) return;
        const failure = err instanceof ApiError && err.type !== "FailedValidation" ? describeError(err) : t`This authorization link is not valid.`;
        setFetched({ key, failure });
      });
    return () => {
      alive = false;
    };
    // the words are read once with the answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);

  const preview = fetched?.key === key ? fetched.preview : undefined;
  const failure = fetched?.key === key ? fetched.failure : undefined;
  const installs = preview?.scopes.includes("bot.install") ?? false;

  async function decide(approve: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      const body = authorizeBody(params, approve, installs ? { server } : undefined);
      const { redirect } = await client.api.post("/oauth2/authorize", body);
      // The server only answers with the app's registered redirect URI
      await Linking.openURL(redirect).catch(() => {});
      leave();
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiError
          ? err.type === "MissingPermission"
            ? t`You can't give the bot permissions you don't have in that server.`
            : err.type === "AlreadyInServer"
              ? t`The bot is already in that server.`
              : describeError(err)
          : t`Something went wrong.`,
      );
    }
  }

  // closing is answering no, as the web's dialog does
  const cancel = () => {
    if (busy) return;
    if (preview) void decide(false);
    else leave();
  };

  const header = (
    <ScreenHeader back={cancel} modal>
      <View style={{ flex: 1 }} />
    </ScreenHeader>
  );

  if (!preview) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        {header}
        <View style={{ padding: 16, gap: 16 }}>
          {failure ? (
            <View style={{ alignItems: "center", gap: 4 }} testID="oauth-failure">
              <Icon name="warning" size="hero" color={palette.fg2} />
              <AText variant="subheading" weight="bold" color={palette.header} accessibilityRole="header">
                {t`Can't continue`}
              </AText>
              <AText variant="label" color={palette.fg2} accessibilityRole="alert" style={{ alignSelf: "stretch", textAlign: "center" }}>
                {failure}
              </AText>
            </View>
          ) : (
            <View style={{ alignItems: "center", gap: 12 }} testID="oauth-loading" accessibilityLabel={t`Loading…`}>
              <Skeleton width={64} height={64} round />
              <Skeleton width="50%" height={20} />
              <Skeleton width="80%" height={16} />
            </View>
          )}
        </View>
        {failure ? (
          <KeyboardFooter style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
            <AuthButton onPress={leave} testID="oauth-close">
              {t`Close`}
            </AuthButton>
          </KeyboardFooter>
        ) : null}
      </SafeAreaView>
    );
  }

  const app = preview.application;
  const name = app.display_name ?? app.username;
  const botAvatar =
    client.users.get(app._id)?.animatedAvatarURL ??
    (app.avatar ? new SdkFile(client, app.avatar as never).createFileURL() : undefined) ??
    `${client.api.baseURL}/users/${app._id}/default_avatar`;
  const me = client.user;
  const servers = preview.servers ?? [];
  const chosen = servers.find((s) => s._id === server);
  const bits = preview.permissions;
  const perms = bits ? permissionList(bits, permissionNames) : undefined;
  const created = ulidTime(app._id);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right"]}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} testID="oauth-consent">
        {/* the app and you */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Avatar url={botAvatar} name={app.username} size={64} />
          <View style={{ flexDirection: "row", gap: 4 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: palette.borderStrong }} />
            ))}
          </View>
          <Avatar url={me?.animatedAvatarURL} name={me?.displayName ?? me?.username} size={64} />
        </View>
        <View style={{ alignItems: "center", gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <AText autoDir variant="subheading" weight="bold" color={palette.header} numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </AText>
            <BotLabel verified={preview.verified} />
          </View>
          <AText variant="label" color={palette.fg2} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {t`wants to access your Zrzur account`}
          </AText>
        </View>

        <Card>
          <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
            {t`This will allow it to:`}
          </AText>
          {preview.scopes.map((scope) => (
            <Line key={scope} icon="dot" color={palette.online}>
              {scopeText(scope)}
            </Line>
          ))}

          {/* the app's own words, as it wrote them (bold, links), in a box of
              their own that scrolls (web About) */}
          {preview.description ? (
            <View style={{ maxHeight: 112, borderRadius: radius.md, backgroundColor: palette.frame, overflow: "hidden" }}>
              <ScrollView nestedScrollEnabled contentContainerStyle={{ paddingVertical: 10, paddingHorizontal: 12 }}>
                <MessageContent content={preview.description} text={{ size: 13, line: 18 }} />
              </ScrollView>
            </View>
          ) : null}

          {installs ? (
            <>
              <Divider />
              <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
                {t`Add to server`}
              </AText>
              {servers.length ? (
                <SelectField label={t`Add to server`} value={chosen?.name ?? t`Choose a server…`} onPress={() => setPicking(true)} disabled={busy} testID="oauth-server" />
              ) : (
                <AText variant="caption" color={palette.muted}>
                  {t`You don't manage any server it can be added to.`}
                </AText>
              )}
              {perms ? (
                <>
                  <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
                    {linkValue(params, "permissions") ? t`The bot's permissions there:` : t`The bot's permissions there, at most (only the ones you hold, with Manage Roles):`}
                  </AText>
                  {perms.listed.map((permission) => (
                    <Line key={permission} icon="shield" color={palette.onlineText}>
                      {permission}
                    </Line>
                  ))}
                  {perms.other ? (
                    <Line icon="shield" color={palette.onlineText}>
                      {t`Other permissions`}
                    </Line>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}

          <Divider />
          <View style={{ gap: 8 }}>
            <Line small icon="shield-check" color={palette.muted}>
              {preview.verified ? t`Zrzur verified who runs this bot.` : t`This bot is not verified by Zrzur.`}
            </Line>
            <Line small icon="arrow-square-out" color={palette.muted}>
              {t`After you decide you will go to ${redirectHost(preview.redirect_uri)}. You can revoke this at any time under Connected apps.`}
            </Line>
            {created ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Icon name="clock" size="md" color={palette.muted} />
                {/* one sentence (web) */}
                <AText variant="caption" color={palette.muted} style={{ flexShrink: 1 }}>
                  <Trans>
                    Registered since <DateText value={created} />
                  </Trans>
                </AText>
              </View>
            ) : null}
          </View>
        </Card>
        {error ? <ErrorBox message={error} /> : null}
      </ScrollView>
      <KeyboardFooter style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
        <BackButton label={t`Cancel`} onPress={cancel} testID="oauth-cancel" />
        <AuthButton disabled={busy || (installs && !server)} status={busy ? "submitting" : "ready"} onPress={() => void decide(true)} testID="oauth-authorize">
          {t`Authorize`}
        </AuthButton>
      </KeyboardFooter>
      <PickerSheet
        visible={picking}
        title={t`Add to server`}
        options={[{ value: "", label: t`Choose a server…` }, ...servers.map((s) => ({ value: s._id, label: s.name }))]}
        value={server ?? ""}
        onPick={(value) => setServer(value || undefined)}
        onClose={() => setPicking(false)}
        testID="oauth-server-sheet"
      />
    </SafeAreaView>
  );
}
