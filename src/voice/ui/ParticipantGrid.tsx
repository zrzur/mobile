import { useLingui } from "@lingui/react/macro";
import { memo, useState } from "react";
import { FlashList } from "@shopify/flash-list";
import { Pressable, ScrollView, View } from "react-native";

import { useAtTopOnScroll } from "./callPull";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { UserAvatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { PressScale } from "@/ui/kit/Press";
import { usePaneWidth } from "@/ui/kit/usePaneWidth";

import { call, callStore, type Tile } from "../call";
import { BIG_ROOM, bigRoomColumns, bigRoomTile, CALL_EDGE, PHONE_MAX_WIDTH, phoneTiles, TILE_GAP, type TileBox, tileTint } from "../layout";
import { gridColumns, tileOrder } from "../logic";
import { voiceRuntime } from "../native";
import { useStore } from "../store";
import { radius } from "@/theme/tokens";

/** Tile sizes: the phone layout below 600 px, an even grid on a tablet */
function tileBoxes(count: number, width: number): TileBox[] {
  if (width < PHONE_MAX_WIDTH) return phoneTiles(count, width);
  const columns = gridColumns(count, width);
  const inner = Math.min(width, 960) - CALL_EDGE * 2;
  const size = Math.floor((inner - TILE_GAP * (columns - 1)) / columns);
  const height = columns === 1 ? Math.min(size, 420) : Math.floor(size * 0.9);
  return Array.from({ length: count }, () => ({ width: size, height }));
}

/**
 * Everyone in the call as tiles (web: callCard/ParticipantTile with the
 * phone call layout of phoneCall.css): each person on their own steady
 * tint, the first one across and the rest two side by side; a camera fills
 * its tile, a shared screen keeps its bars. Each tile reads only its own
 * speaking flag, so audio levels never re-render the grid.
 */
export function ParticipantGrid({ selfId, onOpen }: { selfId: string | undefined; onOpen?: (id: string) => void }) {
  // the drag down to minimise waits while this list is scrolled (callPull.ts)
  const atTop = useAtTopOnScroll();
  const { t } = useLingui();
  const { palette } = useTheme();
  const { width, onLayout } = usePaneWidth();
  const tiles = useStore(callStore, (s) => s.tiles);
  const status = useStore(callStore, (s) => s.status);
  // before the room is joined: you alone, so the screen is never empty
  const all: Tile[] = tiles.length ? tiles : selfId ? [{ id: selfId, local: true, camera: false, screen: false, micMuted: false }] : [];
  // "Hide others" (web CallFocus): only people with a camera or a shared screen, when there are both kinds
  const [hideOthers, setHideOthers] = useState(false);
  const withVideo = all.filter((tile) => tile.camera || tile.screen);
  const mixed = withVideo.length > 0 && withVideo.length < all.length;
  const list = hideOthers && mixed ? withVideo : all;
  const byId = new Map(list.map((tile) => [tile.id, tile]));
  const order = tileOrder(
    list.map((tile) => tile.id),
    selfId,
  );
  const othersToggle = mixed ? (
    <Pressable
      testID="voice-hide-others"
      accessibilityRole="button"
      accessibilityState={{ selected: hideOthers }}
      onPress={() => setHideOthers((on) => !on)}
      style={({ pressed }) => ({ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 14, marginBottom: 6, borderRadius: radius.full, backgroundColor: pressed ? palette.navHover : palette.overlayScrim })}
    >
      <Icon name={hideOthers ? "users" : "video-camera"} size="md" color={palette.onOverlay} />
      <AText variant="small" weight="semibold" color={palette.onOverlay}>
        {hideOthers ? t`Show others` : t`Hide others`}
      </AText>
    </Pressable>
  ) : null;
  // a big room (up to ~99 people): one size for all, in a list that draws only the tiles on
  // screen, so the phone never holds every camera and avatar at once
  if (order.length >= BIG_ROOM && width > 0) {
    const columns = bigRoomColumns(width);
    const box = bigRoomTile(width);
    return (
      <View testID="voice-grid" onLayout={onLayout} style={{ flex: 1 }}>
        {othersToggle}
        <FlashList
          onScroll={atTop}
          scrollEventThrottle={16}
          data={order}
          numColumns={columns}
          keyExtractor={(id) => id}
          contentContainerStyle={{ paddingHorizontal: CALL_EDGE - TILE_GAP / 2, paddingVertical: 4 }}
          renderItem={({ item }) => (
            <View style={{ padding: TILE_GAP / 2, alignItems: "center" }}>
              <ParticipantTile tile={byId.get(item)!} box={box} compact connecting={status !== "connected"} onOpen={onOpen} />
            </View>
          )}
        />
      </View>
    );
  }
  const boxes = tileBoxes(order.length, width);

  return (
    <View style={{ flex: 1 }}>
    {othersToggle}
    <ScrollView
      testID="voice-grid"
      onLayout={onLayout}
      onScroll={atTop}
      scrollEventThrottle={16}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: CALL_EDGE, paddingVertical: 4, flexDirection: "row", flexWrap: "wrap", gap: TILE_GAP, justifyContent: "center", alignContent: "center" }}
    >
      {order.map((id, index) => {
        const tile = byId.get(id)!;
        return <ParticipantTile key={id} tile={tile} box={boxes[index]} connecting={status !== "connected"} onOpen={onOpen} />;
      })}
    </ScrollView>
    </View>
  );
}

const ParticipantTile = memo(function ParticipantTile({ tile, box, connecting, onOpen, compact }: { tile: Tile; box: TileBox; connecting: boolean; onOpen?: (id: string) => void; /** a big room's small tile: a smaller avatar, the name chip tighter */ compact?: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const user = client.users.get(tile.id);
  const name = useFields(user, (u) => u.displayName ?? u.username) ?? "";
  const speaking = useStore(callStore, (s) => s.speaking.includes(tile.id));
  const facing = useStore(callStore, (s) => s.facing);
  const runtime = voiceRuntime();
  const VideoView = runtime?.rn.VideoView;
  const source = tile.screen ? "screen" : tile.camera ? "camera" : undefined;
  const track = source ? call.videoTrack(tile.id, source) : undefined;
  // web: the avatar is 30 % of the tile's height, 48 to 112 px
  const avatar = compact ? Math.round(Math.max(36, box.height * 0.42)) : Math.round(Math.min(112, Math.max(48, box.height * 0.3)));
  const pressable = !!onOpen && !tile.local;
  const label = tile.local ? `${name} (${t`You`})` : name;

  return (
    <View style={{ width: box.width, height: box.height }}>
      {/* speaking: a 2 px ring in the online colour and a soft 3 px halo (web outline + box-shadow) */}
      {speaking ? <View pointerEvents="none" style={{ position: "absolute", top: -3, bottom: -3, start: -3, end: -3, borderRadius: radius.xl + 3, borderWidth: 3, borderColor: `${palette.online}40` }} /> : null}
      <PressScale
        testID={`voice-tile-${tile.id}`}
        accessibilityRole={pressable ? "button" : undefined}
        accessibilityLabel={tile.micMuted ? `${label}, ${t`Muted`}` : label}
        accessibilityState={{ selected: speaking }}
        disabled={!pressable}
        scale={0.98}
        onPress={() => onOpen?.(tile.id)}
        style={{
          flex: 1,
          borderRadius: radius.xl,
          overflow: "hidden",
          backgroundColor: tileTint(tile.id),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: "center", justifyContent: "center", opacity: connecting && tile.local ? 0.7 : 1 }}>
          {VideoView && track ? (
            <VideoView
              videoTrack={track}
              objectFit={tile.screen ? "contain" : "cover"}
              mirror={tile.local && tile.camera && !tile.screen && facing === "user"}
              style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}
            />
          ) : (
            <UserAvatar user={user} size={avatar} />
          )}
        </View>
        {speaking ? <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, borderRadius: radius.xl, borderWidth: 2, borderColor: palette.online }} /> : null}
        <View pointerEvents="none" style={{ position: "absolute", start: compact ? 4 : 10, bottom: compact ? 4 : 10, end: tile.local && tile.camera && !compact ? 60 : compact ? 4 : 10, flexDirection: "row" }}>
          <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: compact ? 4 : 8, paddingHorizontal: compact ? 6 : 10, paddingVertical: compact ? 2 : 4, borderRadius: radius.md, backgroundColor: palette.overlayScrim }}>
            <AText autoDir variant="small" weight="semibold" color={palette.onOverlay} numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </AText>
            {tile.weak ? (
              <View accessible accessibilityRole="image" accessibilityLabel={tile.weak === "lost" ? t`Connection lost` : t`Weak connection`}>
                <Icon name={tile.weak === "lost" ? "wifi-slash" : "warning"} size="md" color={palette.warningText} />
              </View>
            ) : null}
            {/* web VoiceStatefulUserIcons: muted, then camera, then a shared screen, in the chip's own white */}
            {tile.micMuted ? <Icon name="microphone-slash" size="md" color={palette.onOverlay} /> : null}
            {tile.camera ? <Icon name="video-camera" size="md" color={palette.onOverlay} /> : null}
            {tile.screen ? <Icon name="monitor-arrow-up" size="md" color={palette.onOverlay} /> : null}
          </View>
        </View>
      </PressScale>
      {tile.local && tile.camera && !compact ? (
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
    </View>
  );
});
