import { useLingui } from "@lingui/react/macro";
import type { Client } from "@zrzur/sdk/solid";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { Card } from "@/ui/kit/Layout";
import { TextField } from "@/ui/auth/parts";
import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { Icon, type IconName } from "@/ui/Icon";

import { SettingsPage, SettingsSection, SmallButton, Toggle } from "../parts";
import {
  type Connection,
  type LinkedAccount,
  type LinkedAccounts,
  type ServiceId,
  IN_EU,
  LINKED_CONSENT_VERSION,
  MAX_SHOWN_REPOS,
  PRIVACY_URL,
  RETURN_ORIGIN,
  SERVICES,
  SERVICE_NAMES,
  US_TRANSFER,
  daysLeft,
  needsConsent,
  onProfile,
  returnUrl,
  serviceReturnFields,
  steamReturnFields,
  toggleGame,
  toggleRepo,
} from "./connections-logic";
import { CheckRow, LoadError, Loading, OutlinedButton, useLoad } from "./profile-parts";
import { InkProvider, useProfileInkFor } from "@/ui/profile/parts";
import { SteamGamesSheet, SteamTile } from "@/ui/profile/SteamGames";
import { openExternal } from "@/ui/kit/openLink";
import { radius } from "@/theme/tokens";

const ICONS: Record<ServiceId, IconName> = {
  steam: "game-controller",
  twitch: "video-camera",
  github: "code",
  battlenet: "identification-badge",
  spotify: "music-note",
  xbox: "game-controller",
  playstation: "game-controller",
  bluesky: "at",
};

const base = (service: ServiceId) => `/users/@me/connections/${service}`;

/**
 * Open the service's sign-in page in the system's sign-in browser and finish
 * the link when it comes back to the return address. Resolves `false` when
 * the person closed the browser.
 */
async function signIn(client: Client, service: ServiceId): Promise<boolean> {
  const { url } = await client.api.raw<{ url: string }>("post", `${base(service)}/start`, { origin: RETURN_ORIGIN });
  const result = await WebBrowser.openAuthSessionAsync(url, returnUrl(service));
  if (result.type !== "success" || !result.url) return false;
  if (service === "steam") {
    const { state, params } = steamReturnFields(result.url);
    await client.api.raw("post", `${base(service)}/finish`, { state, params });
  } else {
    const { state, code, denied } = serviceReturnFields(result.url);
    if (denied || !code) return false;
    await client.api.raw("post", `${base(service)}/finish`, { state, code });
  }
  return true;
}

/** Connections (web settings › Connections): Steam, then Twitch, GitHub, Battle.net, Spotify, Xbox, PlayStation and Bluesky */
export function ConnectionsPage() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  // the Steam pictures draw in the app's own colours here (no profile theme)
  const ink = useProfileInkFor(undefined);
  const fetchData = useCallback(() => client.api.raw<LinkedAccounts>("get", "/users/@me/connections"), [client]);
  const loaded = useLoad(fetchData);
  const data = loaded.data ?? null;
  const error = loaded.data ? null : loaded.error;
  const load = loaded.reload;
  // the clock that opens Refresh again and counts Battle.net's days (web: every 15 s)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <SettingsPage title={t`Connections`} testID="settings-connections">
      <InkProvider ink={ink}>
        <View style={{ gap: 24 }}>
          {error ? (
            <LoadError title={t`We could not load your connections.`} error={error} onRetry={() => void load()} testID="connections-error" />
          ) : !data ? (
            <Loading testID="connections-loading" />
          ) : (
            SERVICES.map((service) => {
              const connection: Connection = data[service] ?? { available: false };
              return connection.account ? (
                <LinkedCard key={service} service={service} account={connection.account} now={now} onChanged={load} />
              ) : (
                <ConnectCard key={service} service={service} available={connection.available} onLinked={load} />
              );
            })
          )}
          {data ? (
            data.bluesky?.account ? (
              <LinkedCard service="bluesky" account={data.bluesky.account} now={now} onChanged={load} />
            ) : (
              <BlueskyConnectCard available={data.bluesky?.available ?? false} onLinked={load} />
            )
          ) : null}
          <View style={{ gap: 8 }}>
            <AText variant="caption" color={palette.fg2}>
              {t`From Steam. Steam is a trademark of Valve Corporation; Zrzur is not affiliated with Valve. Game pictures, achievement names and icons belong to their owners.`}
            </AText>
            <AText variant="caption" color={palette.fg2}>
              {t`Twitch, GitHub and Battle.net are trademarks of their owners. Zrzur is not affiliated with them or endorsed by them.`}
            </AText>
          </View>
        </View>
      </InkProvider>
    </SettingsPage>
  );
}

/** A bold lead ("We will copy:") then its text */
function Para({ lead, children }: { lead?: string; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <AText variant="label" color={palette.fg}>
      {lead ? (
        <AText variant="label" weight="semibold" color={palette.fg}>
          {lead}{" "}
        </AText>
      ) : null}
      {children}
    </AText>
  );
}

/** The consent paragraphs every service shows before linking (and on re-consent) */
function ConsentText({ service, intro }: { service: ServiceId; intro: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const name = SERVICE_NAMES[service];
  const usTransfer = t`${name} is a US company: what we send it and read from it goes to the United States, where your data may be less protected than in the EU (for example, US authorities may be able to access it).`;
  const mayReveal = t`What you play or post there can say something about your beliefs, health or sexuality.`;
  const copy: Record<ServiceId, string> = {
    steam: t`your Steam name and link, your game count, hours played, your 10 most played games with their achievement counts, and up to 60 of your latest achievements in those games with their name, description and the day you unlocked them (no time of day). We take this from what Steam shows publicly and keep it in the EU. Game pictures and achievement icons come from Steam and load through Zrzur's servers, so Steam does not see who views your profile.`,
    twitch: t`your Twitch name, picture, bio and channel link, whether you are a partner or affiliate, the category of your last stream, and whether you are live now with the stream title, and keep them in the EU.`,
    github: t`your GitHub username, name, picture, bio and link, your follower and repository counts, and up to 12 of your most starred own public repositories with their description, language and stars, and keep them in the EU.`,
    battlenet: t`your BattleTag, and nothing else, and keep it in the EU.`,
    spotify: t`your Spotify display name, picture and profile link, and nothing about what you listen to, and keep them in the EU.`,
    xbox: t`your gamertag, and nothing else, and keep it in the EU.`,
    playstation: t`your PSN online ID, and nothing else, and keep it in the EU.`,
    bluesky: t`your handle, its account id, your display name and picture, and keep them in the EU.`,
  };
  const readOnce = t`we read it once, when you link. Link again to update it. We keep no sign-in.`;
  const updates: Record<ServiceId, string> = {
    steam: t`we copy it again only when you press Refresh. Private on Steam means nothing shows here. You can hide or disconnect at any time in Settings; disconnecting deletes this copy.`,
    twitch: t`We give Twitch your channel id so it tells us when you go live or offline; people who can see your profile then see that you are live. We read your name again once a day and keep nothing from Twitch older than 24 hours. We keep no Twitch sign-in.`,
    github: t`we read your repositories again only when you press Refresh. We keep no GitHub sign-in.`,
    battlenet: t`Battle.net lets us keep it for 30 days. Confirm on Battle.net before then to keep it; otherwise we delete it. We keep no Battle.net sign-in.`,
    spotify: readOnce,
    xbox: readOnce,
    playstation: readOnce,
    bluesky: readOnce,
  };
  const steam = service === "steam";
  return (
    <View style={{ gap: 8 }}>
      {intro ? <Para>{steam ? t`You will sign in on Steam's own page. Zrzur never sees that password.` : t`You will sign in on ${name}'s own page. Zrzur never sees that password.`}</Para> : null}
      <Para lead={t`We will copy:`}>{copy[service]}</Para>
      {intro ? (
        <Para lead={t`Who sees it:`}>
          {steam
            ? t`anyone who can open your Zrzur profile. If you are under 18, or we do not know your age, only your friends. You see a preview first and can hide any game; a hidden game and its achievements show nowhere.`
            : t`nobody until you switch it on. Then anyone who can open your Zrzur profile. If you are under 18, or we do not know your age, only your friends.`}
        </Para>
      ) : null}
      {/* Steam says what to keep in mind before how it updates; the others after (web) */}
      {steam ? (
        <>
          <Para lead={t`Keep in mind:`}>{`${t`this ties your Steam account to your Zrzur account. The unlock days show when you played.`} ${usTransfer} ${mayReveal}`}</Para>
          <Para lead={t`Updates:`}>{updates.steam}</Para>
        </>
      ) : (
        <>
        <Para lead={t`Updates:`}>{`${updates[service]} ${t`Disconnecting deletes everything we copied.`}`}</Para>
        <Para lead={t`Keep in mind:`}>
          {`${t`This ties your ${name} account to your Zrzur account.`} ${US_TRANSFER.includes(service) ? `${usTransfer} ` : ""}${mayReveal} `}
          <AText variant="label" weight="semibold" color={palette.link} style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => void openExternal(PRIVACY_URL)}>
            {t`Privacy Policy: linked accounts`}
          </AText>
        </Para>
        </>
      )}
    </View>
  );
}

/** The box people tick before linking */
function ConsentBox({ service, agreed, onChange }: { service: ServiceId; agreed: boolean; onChange: (on: boolean) => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const name = SERVICE_NAMES[service];
  // a service in the EU names no transfer (web ConsentLabel inEu)
  const label = IN_EU.includes(service)
    ? t`I agree that Zrzur copies this and shows it on my profile, including anything it may reveal about me.`
    : t`I agree that Zrzur copies this and shows it on my profile, including anything it may reveal about me, and exchanges this data with ${name} in the United States.`;
  return (
    <CheckRow compact checked={agreed} onChange={onChange} label={label} testID={`consent-${service}`}>
      <AText variant="label" color={palette.fg}>
        {label}
      </AText>
    </CheckRow>
  );
}

/** The account row on top of a card: icon, title, description, its control (web SettingsRow) */
function AccountRow({ service, title, description, control }: { service: ServiceId; title: string; description?: ReactNode; control?: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 8, minHeight: 52, paddingVertical: 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexGrow: 1, flexShrink: 1, flexBasis: 160 }}>
        <Icon name={ICONS[service]} size="lg" color={palette.iconNeutral} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <AText autoDir variant="label" weight="medium" color={palette.fg} numberOfLines={1}>
            {title}
          </AText>
          {typeof description === "string" ? (
            <AText variant="small" color={palette.muted}>
              {description}
            </AText>
          ) : (
            description
          )}
        </View>
      </View>
      {control}
    </View>
  );
}

/** Everything under the account row, 16 px in, an inset hairline above (web Body) */
function Body({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={{ padding: 16, gap: 16 }}>
      <View style={{ position: "absolute", top: 0, start: 16, end: 16, height: 1, backgroundColor: palette.borderSubtle }} />
      {children}
    </View>
  );
}

/** The consent step, in the group's own tint (web Consent _phone) */
function Consent({ title, children }: { title: string; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View accessibilityRole="none" style={{ gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: palette.navHover }}>
      <AText variant="body" weight="semibold" color={palette.fg} accessibilityRole="header">
        {title}
      </AText>
      {children}
    </View>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>{children}</View>;
}

function ErrorLine({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <AText accessibilityRole="alert" variant="smallLoose" color={palette.danger}>
      {children}
    </AText>
  );
}

/** A 14/20 line in the secondary colour (web Note) */
function CardNote({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <AText variant="label" color={palette.fg2}>
      {children}
    </AText>
  );
}

/** The note about disconnecting and the buttons, one line when it fits (web Footer) */
function Footer({ note, children }: { note: string; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 }}>
        <AText variant="caption" color={palette.fg2}>
          {note}
        </AText>
      </View>
      <Actions>{children}</Actions>
    </View>
  );
}

/** Not linked yet: what linking shows, then the consent step */
function ConnectCard({ service, available, onLinked }: { service: ServiceId; available: boolean; onLinked: () => Promise<void> }) {
  const { t } = useLingui();
  const client = useClient();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = SERVICE_NAMES[service];
  const steam = service === "steam";
  const connect = steam ? t`Connect Steam` : t`Connect ${name}`;
  const line: Record<ServiceId, string> = {
    steam: t`Your Steam name, games and achievements.`,
    twitch: t`Your Twitch channel, and when you are live.`,
    github: t`Your GitHub account and your best public repositories.`,
    battlenet: t`Your BattleTag, so friends can add you.`,
    spotify: t`Your Spotify profile.`,
    xbox: t`Your gamertag, so friends can add you.`,
    playstation: t`Your PSN online ID, so friends can add you.`,
    bluesky: t`Your Bluesky handle.`,
  };
  const description = available ? line[service] : steam ? t`Steam can't be linked on this server yet.` : t`${name} can't be linked on this server yet.`;

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const linked = await signIn(client, service);
      if (linked) {
        setOpen(false);
        setAgreed(false);
      }
      await onLinked();
    } catch (err) {
      const reason = describeError(err);
      setError(`${steam ? t`Steam could not be opened.` : t`${name} could not be opened.`} ${reason}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection title={name}>
      <Card padding={0} gap={0} testID={`connect-card-${service}`}>
        <AccountRow
          service={service}
          title={steam ? t`Connect Steam` : t`Not linked`}
          description={description}
          control={available && !open ? <SmallButton primary label={connect} onPress={() => setOpen(true)} testID={`connect-${service}`} /> : null}
        />
        {open ? (
          <Body>
            <Consent title={connect}>
              <ConsentText service={service} intro />
              <ConsentBox service={service} agreed={agreed} onChange={setAgreed} />
              {error ? <ErrorLine>{error}</ErrorLine> : null}
              <Actions>
                <OutlinedButton
                  label={t`Not now`}
                  disabled={busy}
                  onPress={() => {
                    setOpen(false);
                    setAgreed(false);
                    setError(null);
                  }}
                />
                <SmallButton primary label={steam ? t`Continue to Steam` : t`Continue to ${name}`} onPress={() => void go()} disabled={!agreed || busy} testID={`continue-${service}`} />
              </Actions>
            </Consent>
          </Body>
        ) : null}
      </Card>
    </SettingsSection>
  );
}

/** Where to put the code that proves a Bluesky handle (any one of them) */
type BlueskyChallenge = { handle: string; code: string; dns_name: string; file_url: string; profile: boolean };

/** A line of Latin text that may be long (a code, a DNS name, an address) */
function Mono({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <AText variant="label" color={palette.fg} selectable style={{ fontFamily: "monospace", writingDirection: "ltr" }}>
      {children}
    </AText>
  );
}

/**
 * Bluesky (web BlueskyCard, P7-15). A handle is a domain name, so there is
 * no sign-in page: the person puts a code where only the handle's owner
 * can (a DNS record, a file on the domain, or their Bluesky profile text),
 * then we check it.
 */
function BlueskyConnectCard({ available, onLinked }: { available: boolean; onLinked: () => Promise<void> }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [handle, setHandle] = useState("");
  const [challenge, setChallenge] = useState<BlueskyChallenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // a plain name keeps the `{name}` placeholder the other services' text uses
  const name = SERVICE_NAMES.bluesky;

  const reset = () => {
    setOpen(false);
    setAgreed(false);
    setChallenge(null);
    setError(null);
  };
  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(`${failed} ${describeError(err)}`);
    } finally {
      setBusy(false);
    }
  };
  const getCode = () =>
    run(async () => {
      setChallenge(await client.api.raw<BlueskyChallenge>("post", `${base("bluesky")}/start`, { handle: handle.trim() }));
    }, t`That did not work.`);
  const check = () =>
    run(
      async () => {
        await client.api.raw("post", `${base("bluesky")}/finish`, { handle: challenge?.handle });
        reset();
        await onLinked();
      },
      t`We could not find the code for this handle yet. Changes to DNS can take a few minutes.`,
    );
  const copy = (code: string) => {
    void Clipboard.setStringAsync(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  const place = (lead: string, value?: string) => (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <AText variant="label" color={palette.fg2}>
        {"•"}
      </AText>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AText variant="label" color={palette.fg2}>
          {lead}
        </AText>
        {value ? <Mono>{value}</Mono> : null}
      </View>
    </View>
  );

  return (
    <SettingsSection title="Bluesky">
      <Card padding={0} gap={0} testID="connect-card-bluesky">
        <AccountRow
          service="bluesky"
          title={t`Not linked`}
          description={available ? t`Your Bluesky handle.` : t`Bluesky can't be linked on this server yet.`}
          control={available && !open ? <SmallButton primary label={t`Connect Bluesky`} onPress={() => setOpen(true)} testID="connect-bluesky" /> : null}
        />
        {open ? (
          <Body>
            <Consent title={t`Connect Bluesky`}>
              <Para>{t`You prove the handle is yours by putting a code where only you can. Bluesky never asks you to sign in for this.`}</Para>
              <Para lead={t`We will copy:`}>{t`your handle, its account id, your display name and picture, and keep them in the EU.`}</Para>
              <Para lead={t`Who sees it:`}>{t`nobody until you switch it on. Then anyone who can open your Zrzur profile. If you are under 18, or we do not know your age, only your friends.`}</Para>
              <Para lead={t`Keep in mind:`}>
                {`${t`${name} is a US company: what we send it and read from it goes to the United States, where your data may be less protected than in the EU (for example, US authorities may be able to access it).`} ${t`What you play or post there can say something about your beliefs, health or sexuality.`} `}
                <AText variant="label" weight="semibold" color={palette.link} style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => void openExternal(PRIVACY_URL)}>
                  {t`Privacy Policy: linked accounts`}
                </AText>
              </Para>
              <ConsentBox service="bluesky" agreed={agreed} onChange={setAgreed} />
              {challenge ? (
                <View style={{ gap: 8 }}>
                  <CardNote>{t`Put this code in one of these places, then press Check:`}</CardNote>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: palette.borderSubtle }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Mono>{challenge.code}</Mono>
                    </View>
                    <OutlinedButton label={copied ? t`Copied` : t`Copy`} onPress={() => copy(challenge.code)} />
                  </View>
                  <View style={{ gap: 4 }}>
                    {place(t`A DNS TXT record named`, challenge.dns_name)}
                    {place(t`A text file at`, challenge.file_url)}
                    {place(t`Anywhere in your Bluesky profile description`)}
                  </View>
                  <CardNote>{t`You can remove the code again once the link is made.`}</CardNote>
                </View>
              ) : (
                <TextField
                  label={t`Bluesky handle`}
                  hideLabel
                  placeholder="name.bsky.social"
                  latin
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  value={handle}
                  editable={agreed && !busy}
                  onChangeText={setHandle}
                  testID="bluesky-handle"
                />
              )}
              {error ? <ErrorLine>{error}</ErrorLine> : null}
              <Actions>
                <OutlinedButton label={t`Not now`} disabled={busy} onPress={reset} />
                {challenge ? (
                  <SmallButton primary label={t`Check`} onPress={() => void check()} disabled={busy} testID="bluesky-check" />
                ) : (
                  <SmallButton primary label={t`Get code`} onPress={() => void getCode()} disabled={!agreed || busy || !handle.trim()} testID="bluesky-get-code" />
                )}
              </Actions>
            </Consent>
          </Body>
        ) : null}
      </Card>
    </SettingsSection>
  );
}

/** "On your profile" / "Not on your profile" beside the section title (web Status) */
function Status({ on }: { on: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <AText variant="caption" weight={on ? "medium" : "regular"} color={on ? palette.fg : palette.fg2}>
      {on ? t`On your profile` : t`Not on your profile`}
    </AText>
  );
}

/** Linked: on/off for the profile, what shows, and the card's own buttons */
function LinkedCard({ service, account, now, onChanged }: { service: ServiceId; account: LinkedAccount; now: number; onChanged: () => Promise<void> }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [notNow, setNotNow] = useState(false);
  const [preview, setPreview] = useState(false);
  const name = SERVICE_NAMES[service];
  const steam = service === "steam";
  const number = (n: number) => new Intl.NumberFormat(i18n.locale).format(n);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (err) {
      const reason = describeError(err);
      setError(`${t`That did not work.`} ${reason}`);
    } finally {
      setBusy(false);
    }
  };
  const edit = (change: Record<string, unknown>) => run(() => client.api.raw("patch", base(service), change));

  const title = account.display_name || (steam ? t`Steam account` : name);
  let description: ReactNode = undefined;
  if (steam) {
    description = account.private
      ? t`This Steam account or its game details are private. Make them public on Steam, then press Refresh.`
      : `${t`${number(account.game_count ?? 0)} games`} · ${t`${number(account.total_hours ?? 0)} hours played`}`;
  } else if (service === "twitch") {
    description = !account.display_name ? (
      t`Waiting for Twitch: the name shows again once Twitch answers.`
    ) : account.live ? (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, borderRadius: radius.full, borderWidth: 1, borderColor: palette.onlineText }}>
          <View style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: palette.onlineText }} />
          <AText variant="caption" weight="medium" color={palette.onlineText}>
            {t`Live now`}
          </AText>
        </View>
        {account.live_title ? (
          <AText autoDir variant="small" color={palette.muted} style={{ flexShrink: 1 }} numberOfLines={1}>
            {account.live_title}
          </AText>
        ) : null}
      </View>
    ) : (
      t`Not live right now.`
    );
  } else if (service === "github") {
    description = t`${number(account.repos?.length ?? 0)} public repositories`;
  } else if (service === "battlenet") {
    const days = account.expires_at !== undefined ? daysLeft(account.expires_at, now) : 0;
    // the warning colour in the last week, calm before (web Warn data-calm)
    description = (
      <AText variant="small" color={days > 7 ? palette.fg2 : palette.warningText}>
        {t`Confirm within ${number(days)} days`}
      </AText>
    );
  } else if (service === "spotify") {
    description = t`Spotify profile`;
  } else if (service === "xbox") {
    description = t`Gamertag`;
  } else if (service === "playstation") {
    description = t`PSN online ID`;
  } else if (service === "bluesky") {
    description = t`Bluesky handle`;
  }

  const hidden = account.hidden_titles ?? [];
  const games = account.games ?? [];
  const shownRepos = account.shown_repos ?? [];
  const canRefresh = now >= account.refresh_after;
  const asking = needsConsent(account) && !notNow;
  const reconsent: Partial<Record<ServiceId, string>> = {
    steam: t`We have updated what you agree to when you link Steam: it now covers game pictures and up to 60 of your latest achievements with the day you unlocked them (no time of day), and it names where your data goes. Until you agree, Refresh stays off and nothing new shows.`,
    twitch: t`We have updated what you agree to when you link Twitch: it now names where your data goes. Until you agree, your channel does not show on your profile and we exchange no data with Twitch about it.`,
    github: t`We have updated what you agree to when you link GitHub: it now names where your data goes. Until you agree, your GitHub account does not show on your profile and Refresh stays off.`,
    battlenet: t`We have updated what you agree to when you link Battle.net: it now names where your data goes. You agree to it the next time you confirm on Battle.net.`,
  };
  const readOnceFooter = t`Read once when you linked. Disconnecting deletes it at once, and takes back any server roles it gave you.`;
  const footer: Record<ServiceId, string> = {
    spotify: readOnceFooter,
    xbox: readOnceFooter,
    playstation: readOnceFooter,
    bluesky: readOnceFooter,
    steam: t`Disconnecting deletes everything Zrzur copied from Steam at once.`,
    battlenet: t`BattleTag from Battle.net. Disconnecting deletes it at once.`,
    github: t`Only public repositories. Refresh reads GitHub again; it never runs by itself.`,
    twitch: t`Live status updates by itself. Disconnecting deletes everything Zrzur copied from Twitch at once.`,
  };
  const reconnect = () => run(() => signIn(client, service));
  // Refresh or Confirm before agreeing to the text in use: the new text shows instead
  const askFirst = () => setNotNow(false);
  // what others would see, with the pictures, before switching it on (web Open preview)
  const shownGames = games.filter((g) => !hidden.includes(g.appid));
  const previewGames = {
    service: "steam",
    display_name: account.display_name,
    profile_url: account.profile_url,
    private: !!account.private,
    game_count: account.game_count,
    total_hours: account.total_hours,
    games: shownGames,
    achievements: (account.achievements ?? []).filter((a) => !hidden.includes(a.appid)),
  };

  return (
    <SettingsSection title={name} aside={<Status on={onProfile(account, now)} />}>
      <Card padding={0} gap={0} testID={`linked-card-${service}`}>
        <AccountRow
          service={service}
          title={title}
          description={description}
          control={<Toggle label={t`Show on my profile`} value={account.shown} disabled={busy} onChange={(shown) => void edit({ shown })} testID={`show-${service}`} />}
        />
        <Body>
          {asking && reconsent[service] ? (
            <Consent title={t`Updated consent for ${name}`}>
              <Para>{reconsent[service]}</Para>
              <ConsentText service={service} intro={false} />
              <ConsentBox service={service} agreed={agreed} onChange={setAgreed} />
              <Actions>
                <OutlinedButton label={steam ? t`Keep it as it is` : t`Not now`} disabled={busy} onPress={() => setNotNow(true)} />
                {service === "battlenet" ? (
                  <SmallButton primary label={t`Continue to ${name}`} onPress={() => void reconnect()} disabled={busy || !agreed} />
                ) : steam ? (
                  <OutlinedButton label={t`Save`} onPress={() => void edit({ consent: LINKED_CONSENT_VERSION })} disabled={!agreed || busy} testID={`consent-save-${service}`} />
                ) : (
                  <SmallButton primary label={t`Save`} onPress={() => void edit({ consent: LINKED_CONSENT_VERSION })} disabled={!agreed || busy} testID={`consent-save-${service}`} />
                )}
              </Actions>
            </Consent>
          ) : null}

          {!account.shown ? (
            <CardNote>{steam ? t`A preview: nothing shows on your profile until you turn it on. Untick any game you want to keep to yourself.` : t`This is a preview. Nothing shows on your profile until you switch it on.`}</CardNote>
          ) : null}

          {steam && games.length ? (
            <View accessibilityLabel={t`Most played games`} style={{ gap: 4 }}>
              {games.map((game) => (
                <CheckRow key={game.appid} compact checked={!hidden.includes(game.appid)} disabled={busy} label={game.name} onChange={(on) => void edit({ hidden_titles: toggleGame(hidden, game.appid, on) })}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
                    <SteamTile url={game.icon_url} name={game.name} size={28} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AText autoDir variant="label" color={palette.fg} numberOfLines={1}>
                        {game.name}
                      </AText>
                      <AText variant="caption" color={palette.fg2} style={{ fontVariant: ["tabular-nums"] }}>
                        {game.achievements_total ? `${t`${number(game.hours)} h`} · ${t`${number(game.achievements_unlocked ?? 0)} of ${number(game.achievements_total ?? 0)} achievements`}` : t`${number(game.hours)} h`}
                      </AText>
                    </View>
                  </View>
                </CheckRow>
              ))}
            </View>
          ) : null}

          {service === "github" && account.repos?.length ? (
            <View style={{ gap: 4 }}>
              <CardNote>{t`Repositories to show (up to ${MAX_SHOWN_REPOS})`}</CardNote>
              {account.repos.map((repo) => {
                const on = shownRepos.includes(repo.id);
                return (
                  <CheckRow key={repo.id} compact checked={on} disabled={busy || (!on && shownRepos.length >= MAX_SHOWN_REPOS)} label={repo.name} onChange={(next) => void edit({ shown_repos: toggleRepo(shownRepos, repo.id, next) })}>
                    <AText variant="label" color={palette.fg} numberOfLines={1} style={{ fontFamily: "monospace", writingDirection: "ltr" }}>
                      {repo.name}
                    </AText>
                    {repo.description ? (
                      <AText autoDir variant="caption" color={palette.fg2} numberOfLines={2}>
                        {repo.description}
                      </AText>
                    ) : null}
                    <AText variant="caption" color={palette.fg2}>
                      {[repo.language, t`${number(repo.stars)} stars`].filter(Boolean).join(" · ")}
                    </AText>
                  </CheckRow>
                );
              })}
            </View>
          ) : null}

          {error ? <ErrorLine>{error}</ErrorLine> : null}

          <Footer note={footer[service]}>
            {steam && !account.private ? <OutlinedButton label={t`Open preview`} onPress={() => setPreview(true)} testID="steam-preview" /> : null}
            {steam || service === "github" ? (
              <OutlinedButton
                label={t`Refresh`}
                disabled={busy || !canRefresh}
                onPress={() => (needsConsent(account) ? askFirst() : void run(() => client.api.raw("post", `${base(service)}/refresh`)))}
                testID={`refresh-${service}`}
              />
            ) : null}
            {service === "battlenet" ? <OutlinedButton label={t`Confirm on Battle.net`} disabled={busy} onPress={() => (needsConsent(account) ? askFirst() : void reconnect())} testID="confirm-battlenet" /> : null}
            <OutlinedButton label={t`Disconnect`} disabled={busy} onPress={() => void run(() => client.api.raw("delete", base(service)))} testID={`disconnect-${service}`} />
          </Footer>
        </Body>
      </Card>
      {steam && preview ? <SteamGamesSheet games={previewGames} visible onClose={() => setPreview(false)} /> : null}
    </SettingsSection>
  );
}
