import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { useNow } from "@/ui/events/useNow";
import { Button } from "@/ui/kit/Button";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelNote } from "@/ui/server/LevelLock";
import { lockedByLevel, perkLimit, perkSpan, perkTop, usePerks } from "@/ui/server/perks";
import { call, callStore } from "@/voice/call";
import { useStore } from "@/voice/store";

import { openCommentary } from "./api";
import { useRoles } from "./hooks";
import { countdown } from "./logic";
import { useCommentaryClosing } from "./store";
import type { Commentary, Tournament } from "./types";

/** The most listeners the contract allows (a server's perks may set fewer) */
const MOST_LISTENERS = 1000;

/** Whether the commentary is live now (on, a room made, and on this match when one is named) */
export function commentaryLive(t: Tournament | undefined, match?: string): boolean {
  const c = t?.commentary;
  if (!c?.enabled || t?.status !== "Running") return false;
  return match ? c.match === match : true;
}

/** Live and on air: not closed by the time limit (Discover's badge, the bracket's mark) */
export const commentaryOnAir = (t: Tournament | undefined, match?: string) => commentaryLive(t, match) && !t?.commentary?.closed_at;

/** The notice shows this long before a free broadcast closes (proposal 0006) */
export const CLOSING_NOTICE_MS = 10 * 60_000;

export type OnAir = {
  /** when the broadcast started (ms), if the server said */
  since?: number;
  /** when it closes (ms): on a server with a time limit */
  closesAt?: number;
  /** the time limit closed the room (`closed_at`) */
  ended: boolean;
  /** in the last ten minutes before the close */
  closing: boolean;
};

const ms = (iso: string | null | undefined) => {
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(at) ? at : undefined;
};

/**
 * The broadcast's time on air (proposal 0007, "Server cost"): `hours` from
 * the perk `tournament_commentary_hours` (undefined: no limit or not sent),
 * `closingAt` from TournamentCommentaryClosing when it belongs to this
 * broadcast. The free time is per server per day (UTC), so the server's own
 * `closes_at` wins; the event, then `on_air_since` + hours, are fallbacks.
 * Without any of them nothing is timed.
 */
export function onAirState(c: Commentary | null | undefined, hours: number | undefined, closingAt: number | undefined, now: number): OnAir {
  const since = ms(c?.on_air_since);
  const ended = !!c?.closed_at;
  const byHours = since !== undefined && hours ? since + hours * 3_600_000 : undefined;
  // an event from an earlier broadcast (before a reopen) does not count
  const event = closingAt !== undefined && (since === undefined || closingAt > since) ? closingAt : undefined;
  const closesAt = ms(c?.closes_at) ?? event ?? byHours;
  const closing = !ended && closesAt !== undefined && closesAt - now <= CLOSING_NOTICE_MS;
  return { since, closesAt, ended, closing };
}

/** Listeners in the room now: everyone in the call but the commentators */
export function listenerCount(inCall: string[], commentators: string[]): number {
  return inCall.filter((id) => !commentators.includes(id)).length;
}

/**
 * "Live commentary" with a Listen button (proposal 0006, "Commentary
 * room"), on the tournament and on the match being commented on. A
 * listener joins without the microphone (it is never asked for) and lands
 * on the voice page, where the room's chat is; a commentator joins to talk.
 * A full room says so instead of failing. The time on air shows, and on a
 * server with a time limit the time left, a notice ten minutes before the
 * close and "The broadcast ended" after it; organisers, referees and the
 * commentators can open it again (proposal 0007, "Server cost").
 */
export function CommentaryCard({ tournament: t, match, testID = "commentary-card" }: { tournament: Tournament; match?: string; testID?: string }) {
  const { t: tr } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const perks = usePerks(t.server);
  const c = t.commentary;
  const channelId = t.commentary_channel ?? undefined;
  const channel = channelId ? client.channels.get(channelId) : undefined;
  const inCall = useFields(channel, (ch) => [...ch.voiceParticipants.keys()]) ?? [];
  const current = useStore(callStore, (s) => s.channelId);
  const names = useFields(client, (cl) => (c?.commentators ?? []).map((id) => cl.users.get(id)?.displayName ?? cl.users.get(id)?.username).filter((n): n is string => !!n), [c?.commentators.join(",")]) ?? [];
  const roles = useRoles(t);
  const closingAt = useCommentaryClosing(t._id);
  const now = useNow(1000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!c || !commentaryLive(t, match)) return null;
  const commentator = !!me && c.commentators.includes(me);
  const max = perkLimit(perks, "tournament_listeners", MOST_LISTENERS);
  const listeners = listenerCount(inCall, c.commentators);
  const here = !!channelId && current === channelId;
  const air = onAirState(c, perkSpan(perks, "tournament_commentary_hours"), closingAt, now);
  const full = !air.ended && !commentator && !here && listeners >= max;
  // the free room is full: Level 3 lets more listen (the route's `top`, else the contract's most)
  const most = perkTop(perks, "tournament_listeners", MOST_LISTENERS);
  const fullHint = full && lockedByLevel(perks) && max < most;
  const canReopen = air.ended && (commentator || roles.organiser || roles.referee);
  const minutes = air.closesAt !== undefined ? Math.max(1, Math.ceil((air.closesAt - now) / 60_000)) : 0;
  const timing =
    air.ended || air.since === undefined
      ? undefined
      : air.closesAt !== undefined
        ? tr`On air ${countdown(now - air.since)} · ${countdown(air.closesAt - now)} left today`
        : tr`On air ${countdown(now - air.since)}`;

  const reopen = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await openCommentary(client, t.server, t._id);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const open = () => {
    if (!channel) return;
    if (!here) void call.join(channel, { listenOnly: !commentator });
    router.push({ pathname: "/voice/[id]", params: { id: channel.id } });
  };

  return (
    <View style={{ gap: 8 }}>
      <View testID={testID} accessibilityRole="summary" style={{ padding: 12, borderRadius: radius.lg, backgroundColor: palette.field, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: radius.full, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}>
          <Icon name="microphone" size="menu" color={palette.danger} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {air.ended ? null : <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.danger }} />}
            <AText variant="bodyTight" weight="semibold" color={palette.fg}>
              {air.ended ? tr`The broadcast ended` : tr`Live commentary`}
            </AText>
          </View>
          <AText variant="small" color={palette.fg2} numberOfLines={2}>
            {air.ended
              ? tr`The broadcast time for today is used up; it opens again tomorrow.`
              : full
                ? tr`The room is full (${max} listeners). Try again in a moment.`
                : names.length
                  ? tr`With ${names.join(" · ")} · ${listeners} listening`
                  : tr`${listeners} listening`}
          </AText>
          {timing ? (
            <AText variant="small" color={air.closing ? palette.warningText : palette.fg2} testID={`${testID}-on-air`} accessibilityLiveRegion="polite">
              {timing}
            </AText>
          ) : null}
        </View>
        {canReopen ? (
          <Button size="sm" variant="primary" icon="microphone" label={tr`Open again`} status={busy ? "submitting" : "ready"} testID={`${testID}-reopen`} onPress={() => void reopen()} />
        ) : channel && !air.ended ? (
          <Button
            size="sm"
            variant={here ? "tonal" : "primary"}
            icon={commentator ? "microphone" : "headphones"}
            label={full ? tr`Room full` : here ? tr`Open` : commentator ? tr`Commentate` : tr`Listen`}
            disabled={full}
            testID={`${testID}-listen`}
            onPress={open}
          />
        ) : null}
      </View>
      {air.closing ? (
        <LevelNote
          testID={`${testID}-closing`}
          text={plural(minutes, {
            one: "Today's broadcast time ends in # minute. Level 3 has no limit.",
            other: "Today's broadcast time ends in # minutes. Level 3 has no limit.",
          })}
        />
      ) : air.ended && lockedByLevel(perks) ? (
        <LevelNote testID={`${testID}-ended-level`} text={tr`Level 3 has no limit.`} />
      ) : fullHint ? (
        <LevelNote testID={`${testID}-full-level`} text={tr`On a Level 3 server up to ${most} people can listen at once.`} />
      ) : null}
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
    </View>
  );
}
