import { useLingui } from "@lingui/react/macro";
import { memo, useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { useClient } from "@/client/ClientProvider";
import { useChannel, useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/auth/parts";
import { UserAvatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { useReduceMotion } from "@/ui/kit/motion";
import { PressScale } from "@/ui/kit/Press";

import { call, callStore, type Tile } from "../call";
import { tileOrder } from "../logic";
import { voiceRuntime } from "../native";
import { useStore } from "../store";

/** Someone of the conversation who is not in the call; `ringing` while their phone rings */
export type Waiting = { id: string; ringing: boolean };

const FACE_MAX = 96;
const FACE_MIN = 40;

/**
 * A DM or group call's people (web: DmCallRoom Tiles, dmCall.css phone):
 * neutral raised tiles in a column, two columns from three people; each
 * face up to 96 px with the name under it, a 3 px online ring and a pulse
 * while they speak. Whoever is rung gets a full tile of their own beside
 * yours, the face dimmed with a muted pulse and "Ringing…" under the name;
 * the other side of a DM who is not rung is an empty dashed outline.
 */
export function DmTiles({ selfId, waiting, onOpen }: { selfId: string | undefined; waiting: Waiting[]; onOpen?: (id: string) => void }) {
  const tiles = useStore(callStore, (s) => s.tiles);
  const status = useStore(callStore, (s) => s.status);
  const list: Tile[] = tiles.length ? tiles : selfId ? [{ id: selfId, local: true, camera: false, screen: false, micMuted: false }] : [];
  const byId = new Map(list.map((tile) => [tile.id, tile]));
  const order = tileOrder(
    list.map((tile) => tile.id),
    selfId,
  );
  const items: ({ kind: "tile"; tile: Tile } | { kind: "waiting"; person: Waiting })[] = [
    ...order.map((id) => ({ kind: "tile" as const, tile: byId.get(id)! })),
    ...waiting.map((person) => ({ kind: "waiting" as const, person })),
  ];
  // three or more: two columns (web data-many)
  const many = items.length > 2;
  const rows = many ? Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => items.slice(i * 2, i * 2 + 2)) : items.map((item) => [item]);

  return (
    <View testID="voice-grid" style={{ flex: 1, gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flex: 1, minHeight: 0, flexDirection: "row", gap: 8 }}>
          {row.map((item) =>
            item.kind === "tile" ? (
              <PersonTile key={item.tile.id} tile={item.tile} connecting={status !== "connected"} onOpen={onOpen} />
            ) : (
              <WaitingTile key={item.person.id} person={item.person} />
            ),
          )}
          {/* an odd last row keeps its tile half wide */}
          {many && row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

/** The tile's frame: field surface, subtle border, radius 14, padding 12 */
function useTileStyle(dashed?: boolean) {
  const { palette } = useTheme();
  return {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: dashed ? "dashed" : "solid",
    borderColor: palette.borderSubtle,
    backgroundColor: dashed ? "transparent" : palette.field,
    overflow: "hidden",
  } as const;
}

/** The face: at most 96 px and about half the tile's height, at least 40 */
function useFaceSize() {
  const [height, setHeight] = useState(0);
  const face = height ? Math.round(Math.max(FACE_MIN, Math.min(FACE_MAX, height * 0.52))) : FACE_MAX;
  return { face, onLayout: (e: { nativeEvent: { layout: { height: number } } }) => setHeight(Math.round(e.nativeEvent.layout.height)) };
}

/** A ring that grows and fades around a face (speaking: online, 1.2 s; ringing: muted, 1.6 s); still with reduce motion */
function PulseRing({ face, color, duration, scale }: { face: number; color: string; duration: number; scale: number }) {
  const reduce = useReduceMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      cancelAnimation(pulse);
      pulse.set(0);
      return;
    }
    pulse.set(withRepeat(withTiming(1, { duration, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(pulse);
  }, [reduce, pulse, duration]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.75 * (1 - pulse.get()), transform: [{ scale: 1 + pulse.get() * (scale - 1) }] }));
  if (reduce) return null;
  const size = face + 6;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute", top: -3, start: -3, width: size, height: size, borderRadius: radius.full, borderWidth: 2, borderColor: color }, ring]}
    />
  );
}

/**
 * Whether this person hears nothing (web PersonTile: your own deafen, the
 * others' "not receiving" from the voice state)
 */
function useDeafened(tile: Tile): boolean {
  const own = useStore(callStore, (s) => tile.local && s.deafen);
  const channelId = useStore(callStore, (s) => s.channelId);
  const other = useFields(useChannel(tile.local ? undefined : channelId), (c) => c.voiceParticipants.get(tile.id)?.isReceiving() === false, [tile.id]) ?? false;
  return tile.local ? own : other;
}

const PersonTile = memo(function PersonTile({ tile, connecting, onOpen }: { tile: Tile; connecting: boolean; onOpen?: (id: string) => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const user = client.users.get(tile.id);
  const name = useFields(user, (u) => u.displayName ?? u.username) ?? "";
  const speaking = useStore(callStore, (s) => s.speaking.includes(tile.id));
  const facing = useStore(callStore, (s) => s.facing);
  const frame = useTileStyle();
  const deafened = useDeafened(tile);
  const { face, onLayout } = useFaceSize();
  const VideoView = voiceRuntime()?.rn.VideoView;
  const source = tile.screen ? "screen" : tile.camera ? "camera" : undefined;
  const track = source ? call.videoTrack(tile.id, source) : undefined;
  const pressable = !!onOpen && !tile.local;
  const label = tile.local ? `${name} (${t`You`})` : name;

  return (
    <PressScale
      testID={`voice-tile-${tile.id}`}
      accessibilityRole={pressable ? "button" : undefined}
      accessibilityLabel={[label, tile.micMuted ? t`Muted` : "", deafened ? t`Deafened` : ""].filter(Boolean).join(", ")}
      accessibilityState={{ selected: speaking }}
      disabled={!pressable}
      scale={0.98}
      onPress={() => onOpen?.(tile.id)}
      onLayout={onLayout}
      style={frame}
    >
      {VideoView && track ? (
        <>
          <VideoView
            videoTrack={track}
            objectFit={tile.screen ? "contain" : "cover"}
            mirror={tile.local && tile.camera && !tile.screen && facing === "user"}
            style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}
          />
          {speaking ? <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, borderRadius: radius.lg, borderWidth: 3, borderColor: palette.online }} /> : null}
          <View pointerEvents="none" style={{ position: "absolute", start: 8, bottom: 8, end: tile.local && tile.camera ? 56 : 8, flexDirection: "row" }}>
            <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.row, backgroundColor: palette.overlayScrim }}>
              <AText autoDir variant="small" weight="semibold" color={palette.onOverlay} numberOfLines={1} style={{ flexShrink: 1 }}>
                {name}
              </AText>
              {tile.micMuted ? <Icon name="microphone-slash" size="md" color={palette.danger} /> : null}
              {deafened ? <Icon name="headphones-slash" size="md" color={palette.danger} /> : null}
            </View>
          </View>
          {tile.local && tile.camera ? (
            <PressScale
              testID="voice-flip-camera"
              accessibilityRole="button"
              accessibilityLabel={t`Flip camera`}
              onPress={() => void call.flipCamera()}
              scale={0.94}
              style={({ pressed }) => ({
                position: "absolute",
                end: 6,
                bottom: 6,
                width: 44,
                height: 44,
                borderRadius: radius.full,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? palette.overlayScrimPressed : palette.overlayScrim,
              })}
            >
              <Icon name="arrows-clockwise" size="lg" color={palette.onOverlay} />
            </PressScale>
          ) : null}
        </>
      ) : (
        <>
          <View style={{ width: face, height: face, opacity: connecting && tile.local ? 0.7 : 1 }}>
            {/* speaking: a 3 px online ring on the face, and a pulse around it */}
            {speaking ? <View pointerEvents="none" style={{ position: "absolute", top: -3, start: -3, width: face + 6, height: face + 6, borderRadius: radius.full, backgroundColor: palette.online }} /> : null}
            {speaking ? <PulseRing face={face} color={palette.online} duration={1200} scale={1.18} /> : null}
            <UserAvatar user={user} size={face} />
          </View>
          <Name name={name} muted={tile.micMuted} deafened={deafened} />
          {tile.weak ? (
            <View accessible accessibilityRole="image" accessibilityLabel={tile.weak === "lost" ? t`Connection lost` : t`Weak connection`} style={{ position: "absolute", top: 8, end: 8 }}>
              <Icon name={tile.weak === "lost" ? "wifi-slash" : "warning"} size="md" color={palette.warningText} />
            </View>
          ) : null}
        </>
      )}
    </PressScale>
  );
});

/** The name under a face: 13/18 semibold, the muted and deafened marks in the danger colour */
function Name({ name, muted, deafened }: { name: string; muted?: boolean; deafened?: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%" }}>
      <AText autoDir variant="small" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
        {name}
      </AText>
      {muted ? (
        <View accessible accessibilityRole="image" accessibilityLabel={t`Muted`}>
          <Icon name="microphone-slash" size="md" color={palette.danger} />
        </View>
      ) : null}
      {deafened ? (
        <View accessible accessibilityRole="image" accessibilityLabel={t`Deafened`}>
          <Icon name="headphones-slash" size="md" color={palette.danger} />
        </View>
      ) : null}
    </View>
  );
}

/** Someone not in the call: dimmed; a full tile with a muted pulse and "Ringing…" while rung, else an empty outline */
function WaitingTile({ person }: { person: Waiting }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const user = client.users.get(person.id);
  const name = useFields(user, (u) => u.displayName ?? u.username) ?? "";
  const frame = useTileStyle(!person.ringing);
  const { face, onLayout } = useFaceSize();
  return (
    <View
      testID={`voice-waiting-${person.id}`}
      accessible
      accessibilityLabel={person.ringing ? `${name}, ${t`Ringing…`}` : name}
      onLayout={onLayout}
      style={frame}
    >
      <View style={{ width: face, height: face }}>
        {person.ringing ? <PulseRing face={face} color={palette.muted} duration={1600} scale={1.3} /> : null}
        <View style={{ opacity: 0.5 }}>
          <UserAvatar user={user} size={face} />
        </View>
      </View>
      <Name name={name} />
      {person.ringing ? (
        <AText variant="caption" color={palette.muted} accessibilityLiveRegion="polite">
          {t`Ringing…`}
        </AText>
      ) : null}
    </View>
  );
}
