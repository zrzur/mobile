import { useEffect } from "react";
import Animated, { Easing, Keyframe, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { Icon } from "../Icon";
import { MOTION_MS, useReduceMotion } from "../kit/motion";
import { AText } from "../kit/Text";

/** The web's small overshoot for the rail bar and badges (ServerList, Unreads `zBadgePop`) */
const POP = Easing.bezier(0.3, 1.45, 0.55, 1);
/** The selected bar's height; smaller states scale it down */
const BAR = 32;
/** A badge going away shrinks back out (the small-motion exit) */
const popOut = new Keyframe({ 0: { transform: [{ scale: 1 }], opacity: 1 }, 100: { transform: [{ scale: 0.4 }], opacity: 0, easing: Easing.in(Easing.cubic) } }).duration(MOTION_MS.exit);

/**
 * The 3 px bar on the inline-start edge of a rail tile: 8 tall unread, 20
 * under a pointer, 32 tall selected. Its height glides (web: 220 ms with a small overshoot).
 */
export function StateBar({ state }: { state: "selected" | "hover" | "unread" | null }) {
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  // a pointer over the tile (iPad trackpad) grows the bar to 20 (web :hover:before)
  const target = state === "selected" ? 32 : state === "hover" ? 20 : state === "unread" ? 8 : 0;
  // a 32 px bar scaled to its height (transform only: no re-layout each frame)
  const height = useSharedValue(target);
  useEffect(() => {
    height.set(reduce ? target : withTiming(target, { duration: 220, easing: POP }));
  }, [height, reduce, target]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0, height.get()) / BAR }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          start: -9,
          top: "50%",
          marginTop: -BAR / 2,
          width: 3,
          height: BAR,
          borderTopEndRadius: radius.xs,
          borderBottomEndRadius: radius.xs,
          backgroundColor: state === "selected" ? palette.accent : palette.unread,
        },
        style,
      ]}
    />
  );
}

/** Scale a badge in from nothing when it first appears (web `zBadgePop`; 240 ms, the small-motion limit) */
function usePop() {
  const reduce = useReduceMotion();
  const scale = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) scale.set(withTiming(1, { duration: 240, easing: POP }));
  }, [reduce, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  // going away: it shrinks back out; reduce motion: it just goes
  return { style, exiting: reduce ? undefined : popOut };
}

/** The mention count dot at the top end of a rail tile: a digit, then a plus for 10 and more */
export function MentionDot({ count }: { count: number }) {
  if (count <= 0) return null;
  return <MentionDotFace count={count} />;
}

function MentionDotFace({ count }: { count: number }) {
  const { palette } = useTheme();
  const pop = usePop();
  return (
    <Animated.View
      exiting={pop.exiting}
      style={[
        {
          position: "absolute",
          top: -2,
          end: -2,
          minWidth: 16,
          height: 16,
          paddingHorizontal: 4,
          borderRadius: radius.row,
          backgroundColor: palette.mentionBadge,
          borderWidth: 2,
          borderColor: palette.frame,
          alignItems: "center",
          justifyContent: "center",
        },
        pop.style,
      ]}
    >
      {count < 10 ? (
        // a fixed 16 px dot: the digit stops growing at 1.2×
        <AText variant="tiny" weight="bold" color={palette.onAccent} maxFontSizeMultiplier={1.2}>
          {String(count)}
        </AText>
      ) : (
        <Icon name="plus" size="xxs" color={palette.onAccent} />
      )}
    </Animated.View>
  );
}

/** The white unread dot at the top end of a rail tile (no mentions) */
export function UnreadDot() {
  const { palette } = useTheme();
  const pop = usePop();
  return (
    <Animated.View
      exiting={pop.exiting}
      style={[
        {
          position: "absolute",
          top: 0,
          end: 0,
          width: 12,
          height: 12,
          borderRadius: radius.sm,
          backgroundColor: palette.unread,
          borderWidth: 2,
          borderColor: palette.frame,
        },
        pop.style,
      ]}
    />
  );
}

/** What is going on in a server's voice channels (SDK `server.voiceStatus`) */
export type VoiceMark = "none" | "voice" | "video" | "screenshare";

const VOICE_ICON = { voice: "speaker-high", video: "video-camera", screenshare: "screencast" } as const;

/**
 * The voice mark at the bottom end of a rail tile while people talk in the
 * server: a speaker, a camera, or a shared screen (web: VoiceStatus.Graphic
 * on the server list)
 */
export function VoiceDot({ status }: { status: VoiceMark }) {
  if (status === "none") return null;
  return <VoiceDotFace status={status} />;
}

function VoiceDotFace({ status }: { status: Exclude<VoiceMark, "none"> }) {
  const { palette } = useTheme();
  const pop = usePop();
  return (
    <Animated.View
      exiting={pop.exiting}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          bottom: -2,
          end: 1,
          width: 18,
          height: 18,
          borderRadius: radius.full,
          backgroundColor: palette.frame,
          alignItems: "center",
          justifyContent: "center",
        },
        pop.style,
      ]}
    >
      <Icon name={VOICE_ICON[status]} size="xs" color={palette.fg} />
    </Animated.View>
  );
}
