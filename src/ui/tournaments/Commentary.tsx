import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { AText } from "@/ui/kit/Text";
import { perkLimit, usePerks } from "@/ui/server/perks";
import { call, callStore } from "@/voice/call";
import { useStore } from "@/voice/store";

import type { Tournament } from "./types";

/** The most listeners the contract allows (a server's perks may set fewer) */
const MOST_LISTENERS = 1000;

/** Whether the commentary is live now (on, a room made, and on this match when one is named) */
export function commentaryLive(t: Tournament | undefined, match?: string): boolean {
  const c = t?.commentary;
  if (!c?.enabled || t?.status !== "Running") return false;
  return match ? c.match === match : true;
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
 * A full room says so instead of failing.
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
  if (!c || !commentaryLive(t, match)) return null;
  const commentator = !!me && c.commentators.includes(me);
  const max = perkLimit(perks, "tournament_listeners", MOST_LISTENERS);
  const listeners = listenerCount(inCall, c.commentators);
  const here = !!channelId && current === channelId;
  const full = !commentator && !here && listeners >= max;

  const open = () => {
    if (!channel) return;
    if (!here) void call.join(channel, { listenOnly: !commentator });
    router.push({ pathname: "/voice/[id]", params: { id: channel.id } });
  };

  return (
    <View testID={testID} accessibilityRole="summary" style={{ padding: 12, borderRadius: radius.lg, backgroundColor: palette.field, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: radius.full, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}>
        <Icon name="microphone" size="menu" color={palette.danger} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.danger }} />
          <AText variant="bodyTight" weight="semibold" color={palette.fg}>
            {tr`Live commentary`}
          </AText>
        </View>
        <AText variant="small" color={palette.fg2} numberOfLines={2}>
          {full ? tr`The room is full (${max} listeners). Try again in a moment.` : names.length ? tr`With ${names.join(" · ")} · ${listeners} listening` : tr`${listeners} listening`}
        </AText>
      </View>
      {channel ? (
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
  );
}
