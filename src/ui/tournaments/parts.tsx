import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon, type IconName } from "@/ui/Icon";
import { ListRow } from "@/ui/kit/ListRow";
import { Pill } from "@/ui/kit/Pill";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelNote } from "@/ui/server/LevelLock";
import { lockedByLevel, perkSpan, usePerks } from "@/ui/server/perks";

import { useNow } from "@/ui/events/useNow";

import { useTournamentLabels } from "./labels";
import { countdown } from "./logic";
import type { Tournament } from "./types";

/** Open a tournament's page */
export function openTournament(serverId: string, id: string) {
  router.push({ pathname: "/tournament/[id]", params: { id, server: serverId } });
}

export function openMatch(serverId: string, tournament: string, match: string) {
  router.push({ pathname: "/tournament-match/[id]", params: { id: match, server: serverId, tournament } });
}

/** The status of a tournament as the app's pill */
export function StatusPill({ status, testID }: { status: Tournament["status"]; testID?: string }) {
  const labels = useTournamentLabels();
  const s = labels.status(status);
  return <Pill label={s.label} tone={s.tone} testID={testID} />;
}

/** The game's mark at the start of a row: a controller in a rounded box */
export function GameMark({ size = 40 }: { size?: number }) {
  const { palette } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}>
      <Icon name="game-controller" size="lg" color={palette.fg2} />
    </View>
  );
}

/**
 * One tournament in a list (server list, Discover, a profile): the game,
 * the name, the format and the start, the status at the end.
 */
export function TournamentRow({ tournament: t, first, server, badge, onPress, testID }: { tournament: Tournament; first?: boolean; server?: string; badge?: ReactNode; onPress?: () => void; testID?: string }) {
  const labels = useTournamentLabels();
  // Discover's answer counts the entries: places taken, and the waiting list
  const taken = t.participant_count;
  const places = typeof taken === "number" ? plural(t.max_participants, { one: `${taken} of # place`, other: `${taken} of # places` }) : "";
  const waiting = t.waitlist_count ? plural(t.waitlist_count, { one: "# on the waiting list", other: "# on the waiting list" }) : "";
  const parts = [t.game?.name, labels.format(t.format), labels.when(t.starts_at), places, waiting].filter(Boolean);
  if (server) parts.unshift(server);
  return (
    <ListRow
      size="lg"
      first={first}
      leading={<GameMark />}
      title={t.name}
      autoDir
      titleLines={1}
      titleEnd={badge}
      description={parts.join(" · ")}
      end={<StatusPill status={t.status} />}
      onPress={onPress ?? (() => openTournament(t.server, t._id))}
      testID={testID ?? `tournament-row-${t._id}`}
    />
  );
}

/** A titled block of a tournament page */
/**
 * An archived tournament (`archived`, proposal 0007 "Server cost"): past the
 * server's history days only its summary, standings and trophies are kept.
 * A server below Level 3 sees what keeps the whole history.
 */
export function ArchivedNote({ tournament: tt, testID = "tournament-archived" }: { tournament: Tournament; testID?: string }) {
  const { t } = useLingui();
  const perks = usePerks(tt.server);
  const days = perkSpan(perks, "tournament_history_days");
  return (
    <View testID={testID} style={{ gap: 8 }}>
      <NoteBox tone="info">
        {days
          ? plural(days, {
              one: "This tournament ended more than # day ago. Only its summary, standings and trophies are kept.",
              other: "This tournament ended more than # days ago. Only its summary, standings and trophies are kept.",
            })
          : t`Only the summary, standings and trophies of this tournament are kept.`}
      </NoteBox>
      {lockedByLevel(perks) ? <LevelNote testID={`${testID}-level`} text={t`A Level 3 server keeps the whole history: matches, log and votes.`} /> : null}
    </View>
  );
}

export function Block({ title, aside, children, testID }: { title?: string; aside?: ReactNode; children: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ gap: 12 }}>
      {title ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header" style={{ flex: 1 }}>
            {title}
          </AText>
          {aside}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** One fact: an icon, a label and its value */
export function Fact({ icon, label, value, testID }: { icon: IconName; label: string; value: string; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 32 }}>
      <Icon name={icon} size="md" color={palette.fg2} />
      <AText variant="label" color={palette.fg2} style={{ minWidth: 96 }}>
        {label}
      </AText>
      <AText autoDir variant="label" weight="semibold" color={palette.fg} style={{ flex: 1 }}>
        {value}
      </AText>
    </View>
  );
}

/** A caption over a field (the Select and toggles carry no visible label) */
export function FieldCaption({ children, hint }: { children: string; hint?: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <AText variant="caption" weight="semibold" color={palette.fg2}>
        {children}
      </AText>
      {hint ? (
        <AText variant="small" color={palette.muted}>
          {hint}
        </AText>
      ) : null}
    </View>
  );
}

/** "Starts in 01:02:03": the live countdown line */
/** A countdown to `until` that ticks by itself (only this line draws again each second) */
export function TickingCountdown({ label, until, testID }: { label: string; until: number; testID?: string }) {
  const now = useNow(1000);
  return <CountdownLine label={label} value={countdown(until - now)} testID={testID} />;
}

export function CountdownLine({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View testID={testID} accessibilityLabel={`${label} ${value}`} accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="timer" size="md" color={palette.warningText} />
      <AText variant="label" color={palette.fg2}>
        {label}
      </AText>
      <AText variant="label" weight="bold" color={palette.warningText} accessibilityLabel={t`${value} left`}>
        {value}
      </AText>
    </View>
  );
}
