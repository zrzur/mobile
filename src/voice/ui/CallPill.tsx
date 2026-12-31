import { useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { type PanGesture, GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useClient } from "@/client/ClientProvider";
import { useChannel, useFields, useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { Avatar, UserAvatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { isRTL } from "@/ui/kit/direction";
import { haptics } from "@/ui/kit/haptics";
import { useAppear } from "@/ui/kit/appear";
import { FADE_MS, SHEET_SPRING, useReduceMotion } from "@/ui/kit/motion";
import { PressScale } from "@/ui/kit/Press";

import { call, callStore } from "../call";
import { micLabel, tileOrder } from "../logic";
import { useStore, useStoreFields } from "../store";
import { callView, closeCallView, expandCallView } from "../view";
import { phaseInCall, type PillBounds, pillSnap, pillVisible } from "../viewLogic";
import { ControlButton } from "./parts";
import { useVoiceText } from "./text";
import { useCallName, useCallPhase, useCallTimer, useOnCallPage } from "./useCall";
import { radius } from "@/theme/tokens";

const EDGE = 16;
const HEIGHT = 56;
/** web PILL_W */
const WIDTH = 216;
const FACE = 32;
/** faces that fit beside the two buttons */
const FACES = 3;

/**
 * The floating call pill while the call is minimised (web: the phone pill
 * of VoiceCallCardPiP): the people's faces (a green ring while they speak,
 * a red mark when muted), then the microphone and hang up. Tap the faces
 * to go back to the call; drag it to the other side or up and down out of
 * the way (it settles against an edge, below the header and above the
 * composer). It stays on every page until the call ends.
 */
export function CallPill() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const text = useVoiceText();
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const view = useStoreFields(callView, ["channelId", "expanded"] as const);
  const callChannel = useStore(callStore, (s) => (s.status === "idle" ? undefined : s.channelId));
  const channelId = view.channelId ?? callChannel;
  const channel = useChannel(channelId);
  const name = useCallName(channel);
  const phase = useCallPhase(channelId);
  const onCallPage = useOnCallPage(channelId);
  const visible = pillVisible({ phase, expanded: view.expanded, onCallPage });
  const timer = useCallTimer(visible && phaseInCall(phase));
  const s = useStoreFields(callStore, ["micOn", "deafen", "canSpeak", "serverMuted", "tiles", "pushToTalk"] as const);
  // push to talk: the pill's microphone is held to talk, as the bar's
  const talk = s.pushToTalk && s.canSpeak && !s.deafen;
  const unmuted = s.micOn && !s.deafen && s.canSpeak;
  const mic = micLabel({ serverMuted: s.serverMuted, canSpeak: s.canSpeak, unmuted });
  const selfId = useSelfId();
  const info = useFields(channel, (c) => ({ icon: c.iconURL, recipient: c.type === "DirectMessage" ? c.recipient?.id : undefined }));
  const client = useClient();
  const pillWidth = Math.min(WIDTH, width - EDGE * 2);

  const bounds: PillBounds = {
    width,
    height,
    pillWidth,
    pillHeight: HEIGHT,
    // under the page header, above the composer and the tab bar
    top: insets.top + 60,
    bottom: height - insets.bottom - 150 - HEIGHT,
    edge: EDGE,
  };
  // distance from the start edge, and from the top
  const x = useSharedValue(Math.max(EDGE, width - pillWidth - EDGE));
  const y = useSharedValue(insets.top + 64);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const rtl = isRTL();

  // a commit each time it settles records where it is: Android draws Reanimated's
  // transform outside React's tree, while taps are placed by React's tree
  const [rest, setRest] = useState(0);
  const settleTo = (pos: { x: number; y: number; vx: number; vy: number }) => {
    const to = pillSnap(pos, latest.current.bounds);
    haptics.selection();
    const done = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(setRest, (n: number) => n + 1);
    };
    // into place with the finger's speed (reduce motion: a short ease)
    x.set(latest.current.reduce ? withTiming(to.x, { duration: FADE_MS }) : withSpring(to.x, { ...SHEET_SPRING, velocity: pos.vx }));
    y.set(latest.current.reduce ? withTiming(to.y, { duration: FADE_MS }, done) : withSpring(to.y, { ...SHEET_SPRING, velocity: pos.vy }, done));
  };
  const latest = useRef({ bounds, reduce, settleTo });
  useEffect(() => {
    latest.current = { bounds, reduce, settleTo };
  });
  const settle = useCallback((pos: { x: number; y: number; vx: number; vy: number }) => latest.current.settleTo(pos), []);
  const panConfig = useMemo(
    () => ({
      minDistance: 6,
      onActivate: () => {
        "worklet";
        startX.set(x.get());
        startY.set(y.get());
      },
      onUpdate: (e: { translationX: number; translationY: number }) => {
        "worklet";
        x.set(startX.get() + (rtl ? -e.translationX : e.translationX));
        y.set(startY.get() + e.translationY);
      },
      onDeactivate: (e: { velocityX: number; velocityY: number }) => {
        "worklet";
        scheduleOnRN(settle, { x: x.get(), y: y.get(), vx: rtl ? -e.velocityX : e.velocityX, vy: e.velocityY });
      },
    }),
    [x, y, startX, startY, rtl, settle],
  );
  const pan: PanGesture = usePanGesture(panConfig);
  // moved by transform only (no top/left re-layout on every frame of the drag)
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: rtl ? width - pillWidth - x.get() : x.get() }, { translateY: y.get() }] }));
  // it comes and goes with a fade and a small rise (not popping in and out)
  const appear = useAppear();

  if (!visible || !channelId) return null;
  const line =
    phaseInCall(phase)
      ? timer
      : phase === "ringing"
        ? t`Ringing…`
        : phase === "unavailable"
          ? t`Voice isn't available in this build.`
          : text.status(phase === "connecting" || phase === "reconnecting" || phase === "disconnected" ? phase : "connecting");
  const byId = new Map(s.tiles.map((tile) => [tile.id, tile]));
  const ids = tileOrder(
    s.tiles.map((tile) => tile.id),
    selfId,
  );
  const shown = ids.slice(0, FACES);
  const label = `${t`Return to call`}: ${name}`;
  const value = [line, unmuted ? undefined : t`Muted`].filter(Boolean).join(", ");

  return (
    <Animated.View entering={appear.entering} exiting={appear.exiting} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
    <GestureDetector gesture={pan}>
      <Animated.View
        testID="call-pill"
        nativeID={`call-pill-${rest}`}
        style={[
          {
            position: "absolute",
            top: 0,
            left: 0,
            width: pillWidth,
            height: HEIGHT,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingVertical: 6,
            paddingStart: 10,
            paddingEnd: 6,
            borderRadius: radius.full,
            backgroundColor: palette.barFill,
            borderWidth: 1,
            borderColor: palette.popoverBorder,
            shadowColor: palette.shadow,
            shadowOpacity: 0.45,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 10 },
            elevation: 12,
          },
          place,
        ]}
      >
        <PressScale
          testID="call-pill-open"
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={value ? { text: value } : undefined}
          onPress={() => expandCallView(channelId)}
          haptic="light"
          scale={0.96}
          style={{ flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, overflow: "hidden" }}
        >
          {shown.length ? (
            shown.map((id) => <PillFace key={id} userId={id} muted={!!byId.get(id)?.micMuted} />)
          ) : (
            // before anyone joined: the one being called
            <View style={{ opacity: 0.6 }}>
              {info?.recipient ? <UserAvatar user={client.users.get(info.recipient)} size={FACE} /> : <Avatar url={info?.icon} name={name} size={FACE} />}
            </View>
          )}
        </PressScale>
        <ControlButton
          size={34}
          iconSize="menu"
          testID="call-pill-microphone"
          icon={unmuted ? "call-mic" : "call-mic-off"}
          tone={talk ? (unmuted ? "on" : "neutral") : unmuted ? "neutral" : "off"}
          pressed={talk ? unmuted : !unmuted}
          disabled={!s.canSpeak}
          onPressIn={
            talk
              ? () => {
                  haptics.light();
                  void call.holdToTalk(true);
                }
              : undefined
          }
          onPressOut={talk ? () => void call.holdToTalk(false) : undefined}
          label={talk ? t`Hold to talk` : mic === "serverMuted" ? t`Server muted` : mic === "missing" ? t`Missing permission` : mic === "mute" ? t`Mute` : t`Unmute`}
          onPress={() => {
            if (talk) return;
            haptics.light();
            void call.toggleMute();
          }}
        />
        <ControlButton
          size={34}
          width={44}
          iconSize="menu"
          testID="call-pill-disconnect"
          icon="call-end"
          tone="danger"
          label={phase === "ringing" ? t`Cancel` : t`Disconnect`}
          onPress={() => {
            haptics.medium();
            closeCallView();
            call.leave();
          }}
        />
      </Animated.View>
    </GestureDetector>
    </Animated.View>
  );
}

/** One face: a 2 px online ring (offset 1) that lights in 90 ms and fades over 300 ms; a red mark when muted */
function PillFace({ userId, muted }: { userId: string; muted: boolean }) {
  const { palette } = useTheme();
  const client = useClient();
  const reduce = useReduceMotion();
  const speaking = useStore(callStore, (st) => st.speaking.includes(userId));
  const ring = useSharedValue(speaking ? 1 : 0);
  useEffect(() => {
    ring.set(reduce ? (speaking ? 1 : 0) : withTiming(speaking ? 1 : 0, { duration: speaking ? 90 : 300 }));
  }, [speaking, reduce, ring]);
  const ringStyle = useAnimatedStyle(() => ({ opacity: ring.get() }));
  return (
    <View testID={`call-pill-face-${userId}`} style={{ width: FACE, height: FACE, flexShrink: 0 }}>
      <UserAvatar user={client.users.get(userId)} size={FACE} />
      <Animated.View
        pointerEvents="none"
        style={[{ position: "absolute", top: -3, bottom: -3, start: -3, end: -3, borderRadius: radius.full, borderWidth: 2, borderColor: palette.online }, ringStyle]}
      />
      {muted ? (
        <View
          testID="call-pill-muted"
          style={{
            position: "absolute",
            end: -5,
            bottom: -5,
            width: 20,
            height: 20,
            borderRadius: radius.full,
            borderWidth: 2,
            borderColor: palette.field,
            backgroundColor: palette.danger,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="microphone-slash" size="xxs" color={palette.knob} />
        </View>
      ) : null}
    </View>
  );
}
