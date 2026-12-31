import { memo } from "react";
import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { mixHex } from "@/client/connection";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { callStore } from "@/voice/call";
import { occupancy } from "@/voice/logic";
import { roomLive } from "@/voice/roomLive";
import { useStore, useStoreFields } from "@/voice/store";

import { UserAvatar } from "../Avatar";
import { Icon } from "../Icon";
import { AText } from "../kit/Text";

/** Two digits, like the web's "03 | 10" (web VoiceOccupancy) */
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The participant count pill at the end of a voice channel row (web
 * VoiceOccupancy, phone: 20 px, 12/600 tabular): "03", or "03 | 10" when the
 * room has a user limit; a full room turns warning.
 */
export function VoiceOccupancy({ channel }: { channel: Channel | undefined }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const facts = useFields(channel, (c) => ({ count: c.voiceParticipants.size, max: c.voice?.maxUsers || undefined }));
  if (!facts) return null;
  const room = occupancy(facts.count, facts.max);
  if (room.maximum === undefined && room.count === 0) return null;
  const border = room.full ? mixHex(palette.warningText, palette.frame, 45) : palette.borderSubtle;
  const number = { fontVariant: ["tabular-nums" as const], lineHeight: 18 };
  return (
    <View
      testID={`voice-occupancy-${channel?.id}`}
      accessible
      accessibilityLabel={room.full ? t`This voice channel is full.` : room.count === 1 ? t`1 person is here` : t`${String(room.count)} people are here`}
      style={{
        flexShrink: 0,
        flexDirection: "row",
        height: 20,
        borderRadius: radius.sm,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: border,
        backgroundColor: mixHex(palette.fg, palette.field, 8),
      }}
    >
      <AText variant="caption" weight="semibold" color={room.full ? palette.warningText : palette.fg2} maxFontSizeMultiplier={1.2} style={[number, { paddingHorizontal: 5 }]}>
        {pad(room.count)}
      </AText>
      {room.maximum !== undefined ? (
        <AText
          variant="caption"
          weight="semibold"
          color={room.full ? palette.warningText : palette.muted}
          maxFontSizeMultiplier={1.2}
          style={[number, { paddingHorizontal: 5, borderStartWidth: 1, borderColor: border, backgroundColor: mixHex(palette.fg, palette.frame, 4) }]}
        >
          {pad(room.maximum)}
        </AText>
      ) : null}
    </View>
  );
}

/**
 * Who is in a voice channel, under its row (web VoiceChannelPreview): 24 px
 * round avatars and names, hanging under the channel name, with muted,
 * deafened, camera and screen marks at the end. Someone speaking (in the call
 * you are in) gets an accent ring. The room's status line stands above them.
 */
export function VoicePeople({ channel }: { channel: Channel | undefined }) {
  const ids = useFields(channel, (c) => [...c.voiceParticipants.keys()]) ?? [];
  const { speaking, channelId } = useStoreFields(callStore, ["speaking", "channelId"] as const);
  const status = useStore(roomLive, (l) => (channel ? l.status[channel.id] : undefined));
  const { palette } = useTheme();
  if (!channel || !ids.length) return null;
  const live = channelId === channel.id ? speaking : [];
  return (
    <View testID={`voice-people-${channel.id}`} style={{ marginStart: 36, marginEnd: 16, marginBottom: 4 }}>
      {status ? (
        <AText testID={`voice-status-${channel.id}`} autoDir variant="small" color={palette.muted} numberOfLines={1} style={{ paddingHorizontal: 4, paddingBottom: 2 }}>
          {status}
        </AText>
      ) : null}
      {ids.map((id) => (
        <VoicePerson key={id} channel={channel} userId={id} speaking={live.includes(id)} />
      ))}
    </View>
  );
}

// memo: in a busy room someone starting to speak redraws that one row, not all of them
const VoicePerson = memo(function VoicePerson({ channel, userId, speaking }: { channel: Channel; userId: string; speaking: boolean }) {
  const { palette } = useTheme();
  const client = useClient();
  const user = client.users.get(userId);
  const name = useFields(user, (u) => u.displayName ?? u.username) ?? "";
  const state = useFields(channel, (c) => {
    const p = c.voiceParticipants.get(userId);
    return { muted: p ? !p.isPublishing() : false, deaf: p ? !p.isReceiving() : false, camera: p?.isCamera() ?? false, screen: p?.isScreensharing() ?? false };
  });
  return (
    <View accessible accessibilityLabel={name} style={{ minHeight: 34, padding: 4, gap: 8, flexDirection: "row", alignItems: "center", borderRadius: radius.md }}>
      <View style={{ borderRadius: radius.full, padding: 1, borderWidth: 2, borderColor: speaking ? palette.accent : "transparent", margin: -3 }}>
        <UserAvatar user={user} size={24} />
      </View>
      <AText autoDir variant="labelTight" weight="medium" color={speaking ? palette.fg : palette.muted} numberOfLines={1} style={{ flex: 1 }}>
        {name}
      </AText>
      {state?.screen ? <Icon name="monitor-arrow-up" size="md" color={palette.muted} /> : null}
      {state?.camera ? <Icon name="video-camera" size="md" color={palette.muted} /> : null}
      {state?.deaf ? <Icon name="headphones-slash" size="md" color={palette.muted} /> : state?.muted ? <Icon name="microphone-slash" size="md" color={palette.muted} /> : null}
    </View>
  );
});
