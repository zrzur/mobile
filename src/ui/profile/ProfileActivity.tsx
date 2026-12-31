/**
 * What the person is doing right now, at the top of the profile (web
 * activity/ProfileActivity.tsx and ActivityArt.tsx): one panel per source,
 * the main one first, each with its picture (a letter without one; pictures
 * load only from Zrzur's servers), what it is doing, since when, and its
 * links through the link warning.
 */
import { useLingui } from "@lingui/react/macro";
import type { User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { View } from "react-native";

import { openLink } from "@/chat/overlays";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";

import { type Activity, type ActivitySource, activityStore, attachActivities, ownPicture, pageLink, relativeTime, safeButtonUrl, shownActivities, tileLetter } from "./activity";
import { Chip, ChipText, Section, useInk } from "./parts";

const SOURCES: ActivitySource[] = ["Rpc", "Desktop", "Steam"];

/** A clock that moves every 30 seconds while an activity is shown */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Their activities, as the web's `user.activities`: only while they are seen online (your own always) */
export function useActivities(user: User): Activity[] {
  const client = useClient();
  useEffect(() => attachActivities(client), [client]);
  // the version in the expression: the React Compiler would keep an old list keyed on the id alone
  const version = useSyncExternalStore(activityStore.subscribe, activityStore.version, activityStore.version);
  const seen = useFields(user, (u) => ({ visible: u.relationship === "User" || u.self || (!!u.online && u.status?.presence !== "Invisible") }));
  return seen?.visible && version >= 0 ? shownActivities(activityStore.get(user.id)) : [];
}

function useActivityKind() {
  const { t } = useLingui();
  return (activity: Activity) => {
    switch (activity.type) {
      case "Listening":
        return t({ message: "Listening", context: "activity" });
      case "Watching":
        return t({ message: "Watching", context: "activity" });
      case "Streaming":
        return t({ message: "Streaming", context: "activity" });
      case "Competing":
        return t({ message: "Competing", context: "activity" });
      case "Using":
        return t({ message: "Using", context: "activity" });
      default:
        return t({ message: "Playing", context: "activity" });
    }
  };
}

/** The picture by itself, a small one at its corner; the letter in a soft circle without one */
function ActivityArt({ name, src, badge }: { name: string; src?: string; badge?: string }) {
  const { palette } = useTheme();
  const ink = useInk();
  const [failed, setFailed] = useState<string>();
  const [badgeFailed, setBadgeFailed] = useState<string>();
  const shown = src && failed !== src ? src : undefined;
  return (
    <View testID="activity-art" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 56, height: 56, alignItems: "center", justifyContent: "center", borderRadius: shown ? undefined : radius.full, backgroundColor: shown ? undefined : `${palette.accent}1F` }}>
      {shown ? (
        <Image source={{ uri: shown }} contentFit="contain" style={{ width: 56, height: 56, borderRadius: radius.card }} accessibilityIgnoresInvertColors onError={() => setFailed(shown)} />
      ) : (
        <AText variant="titleTight" weight="semibold" color={ink.themed ? ink.ink : palette.accentText}>
          {tileLetter(name)}
        </AText>
      )}
      {shown && badge && badgeFailed !== badge ? (
        <Image source={{ uri: badge }} contentFit="cover" onError={() => setBadgeFailed(badge)} accessibilityIgnoresInvertColors style={{ position: "absolute", end: -4, bottom: -4, width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: ink.chip, backgroundColor: ink.chip }} />
      ) : null}
    </View>
  );
}

function ActivityPanel({ activity }: { activity: Activity }) {
  const { t, i18n } = useLingui();
  const ink = useInk();
  const client = useClient();
  const kind = useActivityKind();
  const now = useNow();
  const features = client.configuration?.features as { january?: { enabled?: boolean; url?: string }; autumn?: { url?: string } } | undefined;
  const hosts = [features?.january?.enabled ? features.january.url : undefined, features?.autumn?.url];
  const large = ownPicture(activity.large_image, hosts);
  const small = ownPicture(activity.small_image, hosts);
  const started = relativeTime(activity.started_at, now, i18n.locale);
  const ends = relativeTime(activity.ends_at, now, i18n.locale, true);
  const page = pageLink(activity);
  const buttons = page
    ? []
    : (activity.buttons ?? [])
        .map((b) => ({ label: b.label, url: safeButtonUrl(b.url) }))
        .filter((b): b is { label: string; url: string } => !!b.url)
        .slice(0, 2);
  const source = activity.source === "Steam" ? t`From Steam` : activity.source === "Desktop" ? t`Seen by the Zrzur desktop app` : t`Reported by the app`;
  const time = ends ? t`Ends ${ends}` : started ? t({ message: `Started ${started}`, context: "activity" }) : source;
  return (
    <View testID="profile-activity" style={{ gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: ink.chip }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <ActivityArt name={activity.name} src={large ?? small} badge={large ? small : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AText variant="caption" weight="medium" color={ink.ink2} numberOfLines={1}>
            {kind(activity)}
          </AText>
          <AText autoDir variant="bodyTight" weight="semibold" color={ink.ink} numberOfLines={1}>
            {activity.name}
          </AText>
          {activity.details ? (
            <AText autoDir variant="smallLoose" color={ink.ink2} numberOfLines={1}>
              {activity.details}
            </AText>
          ) : null}
          {activity.state ? (
            <AText autoDir variant="smallLoose" color={ink.ink2} numberOfLines={1}>
              {activity.state}
            </AText>
          ) : null}
          <AText testID="activity-time" variant="caption" color={ink.muted} numberOfLines={1} accessibilityHint={source} style={{ fontVariant: ["tabular-nums"] }}>
            {time}
          </AText>
        </View>
      </View>
      {page || buttons.length ? (
        // one under the other on a phone, each 44 px
        <View style={{ gap: 8 }}>
          {page ? (
            <Chip testID="activity-page-link" label={t`Open the official page: ${page.host}`} onPress={() => openLink(page.url)} leading={<Icon name="arrow-square-out" size="sm" color={ink.ink} />}>
              <ChipText>{page.host}</ChipText>
            </Chip>
          ) : null}
          {buttons.map((b, i) => (
            <Chip key={`${b.url}-${i}`} label={b.label} onPress={() => openLink(b.url)} leading={<Icon name="arrow-square-out" size="sm" color={ink.ink} />}>
              <ChipText>{b.label}</ChipText>
            </Chip>
          ))}
        </View>
      ) : null}
      {/* a Steam picture carries Valve's credit */}
      {activity.source === "Steam" && (large || small) ? (
        <AText variant="caption" color={ink.muted}>
          {t`From Steam. Steam is a trademark of Valve Corporation; Zrzur is not affiliated with Valve. Game pictures, achievement names and icons belong to their owners.`}
        </AText>
      ) : null}
    </View>
  );
}

/** "Activity": one panel per source, above every other section */
export function ProfileActivity({ activities, first }: { activities: Activity[]; first: boolean }) {
  const { t } = useLingui();
  const present = SOURCES.map((source) => activities.find((a) => a.source === source)).filter((a): a is Activity => !!a);
  if (!present.length) return null;
  return (
    <Section first={first} title={t`Activity`}>
      {present.map((activity) => (
        <ActivityPanel key={activity.source} activity={activity} />
      ))}
    </Section>
  );
}
