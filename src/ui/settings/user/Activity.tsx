import { useLingui } from "@lingui/react/macro";
import type { User } from "@zrzur/sdk/solid";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { InkProvider, useProfileInkFor } from "@/ui/profile/parts";
import { ProfileActivity, useActivities } from "@/ui/profile/ProfileActivity";

import { ControlRow, InlineError, SettingsPage, SettingsSection, SmallButton, Toggle } from "../parts";

type Privacy = {
  share_activity?: boolean | null;
  share_steam_activity?: boolean;
  /** set by the server: under 18 or no stated age, friends only */
  activity_friends_only?: boolean;
  activity_intro_seen?: boolean;
  /** a private account: friends only too (newer than SDK 2.1.0) */
  private_account?: boolean;
};

/**
 * Activity (web user/activity/ActivitySettings.tsx): whether others see what
 * you are doing right now, Steam "now playing", what others see now, and
 * what is kept (nothing). A phone detects no games or apps itself, like the
 * web in a browser: the desktop app's own parts are not shown.
 */
export function ActivityPage() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [error, setError] = useState<string>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    client.users
      .fetchPrivacy()
      .then((p) => alive && setPrivacy(p as Privacy))
      .catch((err) => alive && setError(describeError(err)));
    return () => {
      alive = false;
    };
  }, [client]);

  const shares = privacy?.share_activity === true;
  const steamFeature = !!(client.configuration?.features as { rich_presence_steam?: boolean } | undefined)?.rich_presence_steam;
  const friendsOnly = privacy?.activity_friends_only === true;

  const change = async (update: Privacy) => {
    const before = privacy;
    if (!before) return;
    setError(undefined);
    setPrivacy({ ...before, ...update });
    try {
      // answering here also answers the one-time question
      const after = await client.users.editPrivacy({ ...update, activity_intro_seen: true } as never);
      setPrivacy(after as Privacy);
    } catch (err) {
      setPrivacy(before);
      setError(describeError(err));
    }
  };

  const me = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));

  return (
    <SettingsPage title={t`Activity`} testID="activity-settings">
      <SettingsSection title={t`Share your activity`}>
        <RowGroup>
          <ControlRow
            first
            icon="waveform"
            title={t`Share what you are doing`}
            description={
              friendsOnly
                ? privacy?.private_account
                  ? t`Only your friends see this, because your account is private.`
                  : t`Only your friends see this, because you are under 18 or have not given your age.`
                : undefined
            }
            control={<Toggle label={t`Share what you are doing`} value={shares} disabled={!privacy} onChange={(on) => void change({ share_activity: on })} testID="activity-share" />}
          />
          {steamFeature ? (
            <ControlRow
              icon="cloud"
              title={t`Show what you play on Steam`}
              description={t`Your public Steam game, also without the desktop app. Link Steam in Connections first.`}
              control={
                <Toggle
                  label={t`Show what you play on Steam`}
                  value={!!privacy?.share_steam_activity}
                  disabled={!privacy || !shares}
                  onChange={(on) => void change({ share_steam_activity: on })}
                  testID="activity-steam"
                />
              }
            />
          ) : null}
          <ControlRow
            icon="desktop"
            title={t`On this device`}
            description={[
              // a phone, like a browser, cannot see running programs
              t`Only in the Zrzur desktop app.`,
              ...(steamFeature
                ? [
                    shares && privacy?.share_steam_activity
                      ? t`Steam is on too: a game you play on Steam shows even without the desktop app.`
                      : t`Without the desktop app, Steam can still show what you play: turn on “Show what you play on Steam”.`,
                  ]
                : []),
            ].join("\n")}
            control={null}
          />
          {me ? <Preview user={me} shares={shares} /> : null}
        </RowGroup>
        <InlineError message={error} />
      </SettingsSection>

      <SettingsSection title={t`Your privacy`}>
        <RowGroup>
          <ControlRow
            first
            icon="info"
            title={t`No history is kept`}
            description={t`Only in memory while you are online, at most 24 hours.`}
            control={<SmallButton label={open ? t`Hide details` : t`Details`} onPress={() => setOpen(!open)} testID="activity-privacy-open" />}
          />
          {open ? (
            // the same words as the privacy policy (legal RP-04), one tap away
            <View style={{ gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: palette.borderSubtle }} testID="activity-privacy">
              {[
                t`On your computer: when sharing and "Detect games and apps" are on, the Zrzur desktop app reads the names of running programs every 15 seconds and compares them with its list and the programs you added. This happens only on your computer: only the name of a matched program is sent to Zrzur, the list of running programs never leaves your computer, and window titles, files and tabs are never read. Your choices (programs turned off, renamed or added, blocked apps, the paired browser extension) are stored only on your computer. Games, apps and the Zrzur extensions for browsers and VS Code report to the desktop app on your computer; they learn nothing about your account from Zrzur. With sharing off, the desktop app reads nothing and listens for nothing.`,
                t`Your activity is shown to the people who can see that you are online: your friends and people in your Servers, and bots with access to presence in those Servers. Nobody sees it while you are invisible or offline, and people you blocked never see it. On accounts of people aged 16 or 17, and accounts with no stated age, only friends see it.`,
                t`Activity: kept only in memory while you are online, and never longer than 24 hours. We keep no history of what you did.`,
                ...(steamFeature
                  ? [
                      t`While you are online, Zrzur asks Steam (Valve, USA) about once a minute which game your linked account is playing, and shows it as your activity. Only games your Steam profile shows publicly. Turn it off and it stops at once. Works on the web and on phones too. Link Steam in Connections first.`,
                    ]
                  : []),
              ].map((fact) => (
                <View key={fact} style={{ flexDirection: "row", gap: 8 }}>
                  {/* a dot in the start margin, so wrapped lines stay aligned in ltr and rtl */}
                  <View style={{ width: 8, paddingTop: 8, alignItems: "center" }}>
                    <View style={{ width: 4, height: 4, borderRadius: radius.full, backgroundColor: palette.muted }} />
                  </View>
                  <AText variant="smallLoose" color={palette.fg2} style={{ flex: 1 }}>
                    {fact}
                  </AText>
                </View>
              ))}
            </View>
          ) : null}
        </RowGroup>
      </SettingsSection>
    </SettingsPage>
  );
}

/** "What others see now": your own activity as your profile shows it */
function Preview({ user, shares }: { user: User; shares: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const activities = useActivities(user);
  const ink = useProfileInkFor(undefined);
  const shown = shares && activities.length > 0;
  return (
    <View style={{ gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
      <AText variant="caption" weight="semibold" color={palette.muted} accessibilityRole="header">
        {t`What others see now`}
      </AText>
      {shown ? (
        <InkProvider ink={ink}>
          <ProfileActivity activities={activities} first />
        </InkProvider>
      ) : (
        <AText variant="smallLoose" color={palette.fg2} testID="activity-nothing">
          {shares ? t`Nothing right now.` : t`Nothing: sharing is off.`}
        </AText>
      )}
    </View>
  );
}
