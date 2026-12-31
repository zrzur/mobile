import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { ReactionEmoji } from "@/chat/reactions/ReactionEmoji";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { TextField } from "@/ui/auth/parts";
import { useEmojiPrefs } from "@/ui/emoji/prefs";
import { Icon } from "@/ui/Icon";
import { Dialog } from "@/ui/kit/Dialog";
import { haptics } from "@/ui/kit/haptics";
import { useReduceMotion } from "@/ui/kit/motion";
import { PressScale } from "@/ui/kit/Press";
import { AText } from "@/ui/kit/Text";
import { showError } from "@/ui/kit/toast";

import { call, callStore } from "../call";
import { reactionPlace } from "../layout";
import { maySetStatus, offeredReactions, probeRoomRoutes, REACTION_MS, reactInCall, roomLive, roomRoutes, setRoomStatus, STATUS_MAX, watchersOf } from "../roomLive";
import { useStore } from "../store";

/**
 * A voice room's status line, and whether you may change it (desktop:
 * voice_channel.rs). Changing it stays hidden on a server without the route.
 */
export function useRoomStatus(channel: Channel | undefined): { status: string | undefined; maySet: boolean } {
  const client = useClient();
  const selfId = useSelfId();
  const status = useStore(roomLive, (l) => (channel ? l.status[channel.id] : undefined));
  const known = useStore(roomRoutes, (r) => r.status);
  const may = useFields(
    channel,
    (c) =>
      maySetStatus({
        voice: !!c.serverId && c.isVoice,
        stage: c.isStage,
        people: c.voiceParticipants.size,
        inRoom: !!selfId && c.voiceParticipants.has(selfId),
        manage: c.havePermission("ManageChannel"),
        speak: c.havePermission("Speak"),
      }),
    [selfId],
  );
  const id = channel?.id;
  useEffect(() => {
    if (may && id) void probeRoomRoutes(client, id);
  }, [client, id, may]);
  return { status, maySet: !!may && known };
}

/** The status line under a room's name; a tap changes it when you may (else plain text). Nothing without either. */
export function RoomStatusLine({ channel, centred }: { channel: Channel; centred?: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const { status, maySet } = useRoomStatus(channel);
  const [editing, setEditing] = useState(false);
  if (!status && !maySet) return null;
  return (
    <>
      <PressScale
        testID="room-status"
        accessibilityRole={maySet ? "button" : "text"}
        accessibilityLabel={status ? (maySet ? `${status}, ${t`Set room status`}` : status) : t`Set room status`}
        disabled={!maySet}
        scale={0.98}
        hitSlop={12}
        onPress={() => setEditing(true)}
        style={{ maxWidth: "100%", alignSelf: centred ? "center" : "stretch" }}
      >
        <AText autoDir={!!status} variant="small" color={status ? palette.fg2 : palette.muted} numberOfLines={centred ? 2 : 1} style={centred ? { textAlign: "center" } : undefined}>
          {status ?? t`Set room status`}
        </AText>
      </PressScale>
      <RoomStatusDialog channel={channel} visible={editing} onClose={() => setEditing(false)} />
    </>
  );
}

/** "Set room status" (desktop: modals/manage.rs): one field, saving it empty clears the line */
export function RoomStatusDialog({ channel, visible, onClose }: { channel: Channel; visible: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const client = useClient();
  const now = useStore(roomLive, (l) => l.status[channel.id] ?? "");
  const [text, setText] = useState<string>();
  const [busy, setBusy] = useState(false);
  const close = () => {
    setText(undefined);
    onClose();
  };
  const save = async () => {
    setBusy(true);
    try {
      await setRoomStatus(client, channel.id, text ?? now);
      haptics.success();
      close();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      testID="room-status-dialog"
      visible={visible}
      onClose={close}
      title={t`Set room status`}
      text={t`Everyone who sees the room reads it. It goes when the last person leaves.`}
      dismissible={!busy}
      actions={[
        { label: t`Save`, kind: "primary", testID: "room-status-save", busy, disabled: (text ?? now).trim() === now, onPress: () => void save() },
        { label: t`Cancel`, onPress: close },
      ]}
    >
      <TextField testID="room-status-field" label={t`What are you doing in here?`} value={text ?? now} onChangeText={setText} maxLength={STATUS_MAX} />
    </Dialog>
  );
}

/**
 * The reaction someone just sent, over their tile in its top end corner
 * (desktop: voice/reactions.rs): up into place, away at the end of its time.
 */
export function TileReaction({ id, height }: { id: string; height: number }) {
  const channel = useStore(callStore, (s) => s.channelId);
  const reaction = useStore(roomLive, (l) => l.reactions[id]);
  if (!reaction || !height || reaction.channel !== channel) return null;
  return <Rising key={reaction.serial} emoji={reaction.emoji} height={height} />;
}

function Rising({ emoji, height }: { emoji: string; height: number }) {
  const reduce = useReduceMotion();
  const { size, edge } = reactionPlace(height);
  const settle = useSharedValue(reduce ? 1 : 0);
  const away = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    settle.set(withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) }));
    away.set(withDelay(REACTION_MS - 300, withTiming(0, { duration: 300 })));
  }, [reduce, settle, away]);
  const move = useAnimatedStyle(() => ({ opacity: Math.min(settle.get(), away.get()), transform: [{ translateY: (1 - settle.get()) * 14 }] }));
  return (
    <Animated.View testID="tile-reaction" pointerEvents="none" style={[{ position: "absolute", top: edge, end: edge }, move]}>
      <ReactionEmoji emoji={emoji} size={size} />
    </Animated.View>
  );
}

/** The row of eight over the call bar: what you use, then the usual ones */
export function ReactionRow({ onDone }: { onDone: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const channel = useStore(callStore, (s) => s.channelId);
  const { recent } = useEmojiPrefs();
  const offered = offeredReactions(recent.map((e) => (e.kind === "custom" ? e.id : e.text)));
  return (
    <View
      testID="call-reactions"
      accessibilityRole="toolbar"
      accessibilityLabel={t`Reactions`}
      style={{ flexDirection: "row", alignSelf: "center", width: "100%", maxWidth: 400, padding: 4, marginBottom: 8, borderRadius: radius.box, borderWidth: 1, borderColor: palette.borderSubtle, backgroundColor: palette.field }}
    >
      {offered.map((emoji) => (
        <PressScale
          key={emoji}
          testID="call-reaction"
          accessibilityRole="button"
          accessibilityLabel={/^[0-9A-Z]{26}$/.test(emoji) ? (recent.find((e) => e.kind === "custom" && e.id === emoji)?.name ?? t`React`) : emoji}
          onPress={() => {
            haptics.light();
            onDone();
            if (channel) reactInCall(client, channel, emoji).catch(showError);
          }}
          style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <ReactionEmoji emoji={emoji} size={26} />
        </PressScale>
      ))}
    </View>
  );
}

/** Tell the room while someone else's shared screen is drawn here */
export function useWatching(id: string, on: boolean) {
  useEffect(() => (on ? call.watchScreen(id) : undefined), [id, on]);
}

/** How many have this shared screen open, with their names read out (desktop: voice/tile.rs); nothing while nobody has */
export function Watchers({ sharer, names }: { sharer: string; /** write the names beside the number */ names?: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const channel = useStore(callStore, (s) => s.channelId);
  const key = useStore(roomLive, (l) => watchersOf(l, channel, sharer).join(","));
  if (!key) return null;
  const ids = key.split(",");
  const who = ids.map((id) => client.users.get(id)).flatMap((u) => (u ? [u.displayName ?? u.username] : []));
  const label = t`Watching: ${who.join(", ")}`;
  return (
    <View testID="screen-watchers" accessible accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: names ? 1 : 0 }}>
      <Icon name="eye" size="md" color={palette.onOverlay} />
      <AText autoDir={names} variant="caption" weight="medium" color={palette.onOverlay} numberOfLines={1} style={{ flexShrink: 1 }}>
        {names && who.length ? who.join(", ") : String(ids.length)}
      </AText>
    </View>
  );
}
