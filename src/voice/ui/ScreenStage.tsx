import { useLingui } from "@lingui/react/macro";
import { memo, useMemo, useState } from "react";
import { Modal, Platform, ScrollView, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { DARK } from "@/theme/palette";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import { UserAvatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { PressScale } from "@/ui/kit/Press";
import { haptics } from "@/ui/kit/haptics";
import { IconButton } from "@/ui/kit/IconButton";

import { call, callStore, type Tile } from "../call";
import { tileOrder } from "../logic";
import { voiceRuntime } from "../native";
import { chooseScreen, NO_SCREEN_FOCUS, nextScreenFocus, remoteShares, type ScreenFocus } from "../screenFocus";
import { useStore } from "../store";
import { useScreenInsets } from "@/ui/kit/screenInsets";

import { pipActiveStore, useTellShownLarge } from "../pip";
import { pipShape } from "../pipLogic";
import { TileReaction, useWatching, Watchers } from "./LiveParts";

/** A face in the strip under a shared screen (web dmCall.css: 64 px squares, 8 apart) */
export const STRIP_FACE = 64;
const STRIP_AVATAR = 40;

/**
 * Whose shared screen the call shows large (rules in screenFocus.ts):
 * someone else's new share takes the stage, it ends with the share.
 */
export function useScreenFocus(): { focus: string | undefined; choose: (id: string) => void } {
  const key = useStore(callStore, (s) => remoteShares(s.tiles).join(","));
  const shares = useMemo(() => (key ? key.split(",") : []), [key]);
  const [state, setState] = useState<ScreenFocus>(NO_SCREEN_FOCUS);
  // derived during render, so a new share never flashes the grid first
  const next = nextScreenFocus(state, shares);
  if (next !== state) setState(next);
  return { focus: next.focus, choose: (id) => setState((s) => chooseScreen(s, id, shares)) };
}

/**
 * A shared screen large, the faces small under it, all in view (web:
 * DmCallRoom FocusView on a phone). A tap on the screen puts it alone on
 * the whole screen; a tap on someone else's share in the strip shows that
 * one large; a tap on a face opens the person.
 */
export function ScreenStage({
  focus,
  selfId,
  onChoose,
  onOpen,
}: {
  focus: string;
  selfId: string | undefined;
  onChoose: (id: string) => void;
  onOpen?: (id: string) => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const tiles = useStore(callStore, (s) => s.tiles);
  const [full, setFull] = useState(false);
  const user = client.users.get(focus);
  const name = useFields(user, (u) => u.displayName ?? u.username) ?? "";
  const order = tileOrder(
    tiles.map((tile) => tile.id),
    selfId,
  );
  const byId = new Map(tiles.map((tile) => [tile.id, tile]));
  // the small window (leaving the app) shows the share shown large here
  useTellShownLarge(focus);
  const inPip = useStore(pipActiveStore, (s) => s);

  return (
    <View testID="voice-screen-stage" style={{ flex: 1, gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
      <PressScale
        testID="voice-screen-large"
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityHint={t`Full screen`}
        scale={0.99}
        haptic="light"
        onPress={() => setFull(true)}
        // a screen letterboxes on a dark, neutral box one step over the page (web: a video darkens its tile)
        style={{ flex: 1, minHeight: 0, borderRadius: radius.lg, overflow: "hidden", backgroundColor: DARK.field }}
      >
        <SharedScreen id={focus} pip />
        <View pointerEvents="none" style={{ position: "absolute", start: 10, bottom: 10, end: 10, flexDirection: "row" }}>
          <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.row, backgroundColor: palette.overlayScrim }}>
            <Icon name="monitor-arrow-up" size="md" color={palette.onOverlay} />
            <AText autoDir variant="small" weight="semibold" color={palette.onOverlay} numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </AText>
            <Watchers sharer={focus} names />
            {/* the whole picture opens it: the mark belongs to the plate, not to a tile of its own */}
            <Icon name="arrows-out" size="md" color={palette.onOverlay} />
          </View>
        </View>
      </PressScale>

      <ScrollView
        testID="voice-screen-strip"
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, height: STRIP_FACE }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 8 }}
      >
        {order.map((id) => {
          const tile = byId.get(id);
          if (!tile) return null;
          const other = tile.screen && !tile.local && id !== focus;
          return <StripFace key={id} tile={tile} onPress={other ? () => onChoose(id) : onOpen && !tile.local ? () => onOpen(id) : undefined} />;
        })}
      </ScrollView>

      <FullScreen id={focus} name={name} visible={full && !inPip} onClose={() => setFull(false)} />
    </View>
  );
}

/** Someone's shared screen, letterboxed (its own shape kept) */
function SharedScreen({ id, pip }: { id: string; pip?: boolean }) {
  const runtime = voiceRuntime();
  const VideoView = runtime?.rn.VideoView;
  // the tile list changes when the share's track arrives or goes
  useStore(callStore, (s) => s.tiles);
  const track = call.videoTrack(id, "screen");
  useWatching(id, !!VideoView && !!track);
  if (!VideoView || !track) return null;
  // iOS: this view goes on as a small window when the app is left (LiveKit's iosPIP)
  const ref = pip && Platform.OS === "ios" ? call.videoTrackRef(id, "screen") : undefined;
  const VideoTrackView = runtime?.rn.VideoTrack;
  if (ref && VideoTrackView) {
    const shape = pipShape(call.videoSize(id, "screen"));
    return (
      <VideoTrackView
        trackRef={ref as never}
        objectFit="contain"
        iosPIP={{ enabled: true, startAutomatically: true, preferredSize: shape }}
        style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}
      />
    );
  }
  return <VideoView videoTrack={track} objectFit="contain" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }} />;
}

/** A 64 px face: the camera when it is on, else the avatar; the speaking ring and a muted mark */
const StripFace = memo(function StripFace({ tile, onPress }: { tile: Tile; onPress?: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const user = client.users.get(tile.id);
  const name = useFields(user, (u) => u.displayName ?? u.username) ?? "";
  const speaking = useStore(callStore, (s) => s.speaking.includes(tile.id));
  const facing = useStore(callStore, (s) => s.facing);
  const VideoView = voiceRuntime()?.rn.VideoView;
  const track = tile.camera ? call.videoTrack(tile.id, "camera") : undefined;
  const label = [tile.local ? `${name} (${t`You`})` : name, tile.screen ? t`Sharing` : "", tile.micMuted ? t`Muted` : ""].filter(Boolean).join(", ");

  return (
    <PressScale
      testID={`voice-strip-${tile.id}`}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      accessibilityState={{ selected: speaking }}
      disabled={!onPress}
      scale={0.94}
      onPress={onPress}
      style={{
        width: STRIP_FACE,
        height: STRIP_FACE,
        padding: 4,
        borderRadius: radius.tile,
        borderWidth: 1,
        borderColor: palette.borderSubtle,
        backgroundColor: palette.field,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {VideoView && track ? (
        <VideoView videoTrack={track} objectFit="cover" mirror={tile.local && facing === "user"} style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }} />
      ) : (
        <UserAvatar user={user} size={STRIP_AVATAR} />
      )}
      <TileReaction id={tile.id} height={STRIP_FACE} />
      {speaking ? <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, borderRadius: radius.tile, borderWidth: 2, borderColor: palette.online }} /> : null}
      {tile.screen ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 3, end: 3, padding: 2, borderRadius: radius.xs, backgroundColor: palette.overlayScrim }}>
          <Icon name="monitor-arrow-up" size="sm" color={palette.onOverlay} />
        </View>
      ) : null}
      {tile.micMuted ? (
        <View pointerEvents="none" style={{ position: "absolute", bottom: 3, end: 3, padding: 2, borderRadius: radius.xs, backgroundColor: palette.overlayScrim }}>
          <Icon name="microphone-slash" size="sm" color={palette.danger} />
        </View>
      ) : null}
    </PressScale>
  );
});

/**
 * Only the shared screen, on the whole screen (web: screenFullscreen.ts).
 * It turns with an iPad or an Android phone; an iPhone keeps the app's
 * portrait (turning it would need expo-screen-orientation). It closes with
 * the close button, Back, or when the share ends.
 */
function FullScreen({ id, name, visible, onClose }: { id: string; name: string; visible: boolean; onClose: () => void }) {
  const { t } = useLingui();
  // a full-screen Modal: the screen's edges, wherever it is opened from
  const insets = useScreenInsets();
  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"]}
      onRequestClose={onClose}
    >
      <View testID="voice-screen-full" accessibilityViewIsModal accessibilityLabel={name} style={{ flex: 1, backgroundColor: DARK.frame }}>
        {visible ? <SharedScreen id={id} /> : null}
        <View style={{ position: "absolute", top: insets.top + 8, end: insets.right + 12 }}>
          <IconButton
            testID="voice-screen-full-close"
            icon="arrows-in"
            tone="overlay"
           
            label={t`Exit full screen`}
            onPress={() => {
              haptics.light();
              onClose();
            }}
          />
        </View>
      </View>
    </Modal>
  );
}
