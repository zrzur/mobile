import { useLingui } from "@lingui/react/macro";
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from "expo-audio";
import { File } from "expo-file-system";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, AppState, Linking, Pressable, View } from "react-native";
import Reanimated, { FadeIn, interpolate, makeMutable, useAnimatedStyle } from "react-native-reanimated";

import { callActive, playback, prepareAudio } from "@/media/playback";
import { useTheme } from "@/theme/ThemeProvider";
import { Icon } from "@/ui/Icon";

import { RText, withAlpha } from "./parts";
import {
  fileNameOf,
  HOLD_CANCEL_DISTANCE,
  HOLD_LOCK_DISTANCE,
  type HoldPhase,
  MAX_VOICE_SECONDS,
  MIN_VOICE_SECONDS,
  WAVEFORM_BARS,
  mediaTime,
  meteringToLevel,
  nextHoldPhase,
  pushLevel,
  VOICE_PREFIX,
  voiceRenameTo,
} from "./voice";
import { haptics } from "@/ui/kit/haptics";
import { useReduceMotion } from "@/ui/kit/motion";
import { radius } from "@/theme/tokens";

/** A finished recording, ready for `client.uploadFile("attachments", file)` */
export type VoiceFile = {
  /** local file address (React Native's FormData takes { uri, name, type }) */
  uri: string;
  /** `voice-message-<ms>.m4a`: the name is what makes it a voice note */
  name: string;
  type: "audio/mp4";
  /** seconds */
  duration: number;
};

/** `stopped`: the system or leaving the app ended the recording early (it can still be sent); `in-call`: a call holds the microphone */
type State = "starting" | "recording" | "limit" | "stopped" | "blocked" | "failed" | "in-call";

const OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64_000,
  isMeteringEnabled: true,
};

// ----- a held microphone: where the finger is (one at a time) -----

/** how far the finger moved from where it went down, for the slide hint and the lock */
const holdDx = makeMutable(0);
const holdDy = makeMutable(0);
let holdPhase: HoldPhase = "idle";
const holdListeners = new Set<() => void>();
function setHoldPhase(next: HoldPhase) {
  if (holdPhase === next) return;
  holdPhase = next;
  holdListeners.forEach((listener) => listener());
}
function subscribeHold(listener: () => void) {
  holdListeners.add(listener);
  return () => void holdListeners.delete(listener);
}
const readHold = () => holdPhase;

/** "‹ Slide to cancel", following the finger and fading as it nears the cancel point */
function SlideHint({ rtl }: { rtl: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const style = useAnimatedStyle(() => {
    const dx = holdDx.get();
    const moved = rtl ? Math.max(0, dx) : Math.min(0, dx);
    return {
      transform: [{ translateX: moved * 0.6 }],
      opacity: interpolate(Math.abs(moved), [0, HOLD_CANCEL_DISTANCE], [1, 0.25], "clamp"),
    };
  });
  return (
    <Reanimated.View style={[{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }, style]}>
      <Icon name="caret-left" size="sm" color={palette.muted} />
      <RText variant="small" color={palette.muted} numberOfLines={1}>
        {t`Slide to cancel`}
      </RText>
    </Reanimated.View>
  );
}

/** The lock above the microphone: slide up to it and the recording goes on without the finger */
function LockPill() {
  const { palette } = useTheme();
  const style = useAnimatedStyle(() => {
    const up = Math.max(0, -holdDy.get());
    return { transform: [{ translateY: -Math.min(up, HOLD_LOCK_DISTANCE) * 0.5 }] };
  });
  return (
    <Reanimated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          position: "absolute",
          end: 5,
          bottom: "100%",
          marginBottom: 8,
          width: 44,
          paddingVertical: 10,
          gap: 4,
          alignItems: "center",
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: palette.borderSoft,
          backgroundColor: palette.field,
          shadowColor: palette.shadow,
          shadowOpacity: palette.dark ? 0.25 : 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
        },
        style,
      ]}
    >
      <Icon name="lock-simple" size="menu" color={palette.muted} />
      <Icon name="caret-up" size="sm" color={palette.muted} />
    </Reanimated.View>
  );
}

/** Stop without throwing: the recorder may be released already */
function safeStop(recorder: { stop(): Promise<void> }) {
  try {
    return recorder.stop().catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

/** The recording under a voice-message name (when the recorder did not take the name it was given) */
function withVoiceName(uri: string): string {
  const name = voiceRenameTo(uri);
  if (!name) return uri;
  try {
    const file = new File(uri);
    file.rename(name);
    return file.uri;
  } catch {
    return uri;
  }
}

function Dot({ paused }: { paused: boolean }) {
  const { palette } = useTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (paused) {
      opacity.setValue(0.5);
      return;
    }
    let loop: Animated.CompositeAnimation | undefined;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive || reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.35, duration: 600, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      alive = false;
      loop?.stop();
      opacity.setValue(1);
    };
  }, [paused, opacity]);
  return <Animated.View style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: palette.danger, opacity }} />;
}

/**
 * The recorder (web VoiceRecorder): live
 * level meter, timer, discard and send. Recording starts as soon as it
 * opens; the microphone is released whenever it closes. Stops at five
 * minutes ("Limit reached"). With `held`, it is a hold-to-record: letting
 * go (`held` turning false) sends. `docked`: in the message box's place,
 * with its size and look (web data-docked), fading in over 140 ms.
 */
export function VoiceRecorder({
  onSend,
  onClose,
  held,
  docked,
}: {
  /** the recording, at least half a second long */
  onSend: (file: VoiceFile) => void;
  /** closed without a recording (discarded, too short, or blocked) */
  onClose: () => void;
  /** hold-to-record: true while the finger is down; false sends */
  held?: boolean;
  /** in the message box's place, with its size and look */
  docked?: boolean;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const reduceMotion = useReduceMotion();
  const recorder = useAudioRecorder(OPTIONS);
  const phase = useSyncExternalStore(subscribeHold, readHold);
  const rtl = i18n.locale === "ar";
  const [state, setState] = useState<State>("starting");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(WAVEFORM_BARS).fill(0.08));
  const done = useRef(false);
  const live = useRef({ onSend, onClose, seconds: 0 });
  useEffect(() => {
    live.current = { onSend, onClose, seconds };
  });

  // start at once; release on close
  useEffect(() => {
    let alive = true;
    (async () => {
      // a call owns the microphone and the audio session: changing the
      // session for a recording would cut the call's microphone (iOS)
      if (callActive()) {
        setState("in-call");
        return;
      }
      const permission = await requestRecordingPermissionsAsync();
      if (!alive) return;
      if (!permission.granted) {
        setState("blocked");
        return;
      }
      playback.pauseCurrent();
      await prepareAudio("record");
      // the uploader sends the file's own name, and the name is what makes
      // it a voice note (web and phone): record straight into
      // voice-message-<ms>.m4a instead of expo-audio's recording-<UUID>.m4a
      await recorder.prepareToRecordAsync({ ...OPTIONS, fileName: `${VOICE_PREFIX}-${Date.now()}` });
      if (!alive) return;
      recorder.record();
      setState("recording");
    })().catch(() => alive && setState("failed"));
    return () => {
      alive = false;
      if (!done.current) {
        done.current = true;
        void safeStop(recorder);
      }
      void prepareAudio("record-end");
    };
  }, [recorder]);

  // leaving the app stops the recording (iOS would end it anyway); what was
  // recorded can still be sent or discarded
  useEffect(() => {
    if (state !== "recording") return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "background") return;
      try {
        recorder.pause();
      } catch {
        // already stopped by the system
      }
      setState("stopped");
    });
    return () => sub.remove();
  }, [state, recorder]);

  // meter and timer: one bar every 100 ms, newest on the end
  useEffect(() => {
    if (state !== "recording") return;
    const timer = setInterval(() => {
      const status = recorder.getStatus();
      const elapsed = status.durationMillis / 1000;
      setSeconds(elapsed);
      // a phone call or Siri took the microphone: the recording ended here
      if (!status.isRecording) {
        setState("stopped");
        return;
      }
      if (elapsed >= MAX_VOICE_SECONDS) {
        recorder.pause();
        setState("limit");
        return;
      }
      setLevels((previous) => pushLevel(previous, meteringToLevel(status.metering)));
    }, 100);
    return () => clearInterval(timer);
  }, [state, recorder]);

  const finish = async () => {
    if (done.current) return;
    const length = live.current.seconds;
    if ((state !== "recording" && state !== "limit" && state !== "stopped") || length < MIN_VOICE_SECONDS) {
      done.current = true;
      void safeStop(recorder);
      live.current.onClose();
      return;
    }
    done.current = true;
    await safeStop(recorder);
    const uri = recorder.uri;
    if (!uri) {
      live.current.onClose();
      return;
    }
    const named = withVoiceName(uri);
    live.current.onSend({ uri: named, name: fileNameOf(named), type: "audio/mp4", duration: length });
  };

  const discard = () => {
    if (!done.current) {
      done.current = true;
      void safeStop(recorder);
    }
    live.current.onClose();
  };

  // hold-to-record: letting go sends
  const wasHeld = useRef(held);
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });
  const discardRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (wasHeld.current && held === false) {
      // locked: it goes on until Send or Discard
      if (readHold() !== "locked") void finishRef.current();
      setHoldPhase("idle");
    }
    wasHeld.current = held;
  }, [held]);
  // slid to the start: thrown away at once, before the finger lifts
  useEffect(() => {
    if (held && phase === "cancel") discardRef.current();
  }, [held, phase]);
  // a held recording closed some other way leaves no phase behind
  useEffect(() => () => setHoldPhase("idle"), []);

  useEffect(() => {
    // start: a light tap; stop: a firmer one
    if (state === "recording") haptics.light();
    else if (state === "stopped") haptics.medium();
  }, [state]);

  useEffect(() => {
    discardRef.current = discard;
  });

  const active = state === "recording" || state === "limit" || state === "stopped";
  /** the finger is still on the microphone: the slide hint and the lock instead of Discard and Send */
  const holding = !!held && phase === "held" && docked;

  return (
    <Reanimated.View
      testID="voice-recorder"
      accessibilityLabel={t`Voice message`}
      entering={docked && !reduceMotion ? FadeIn.duration(140) : undefined}
      style={
        docked
          ? {
              // the message box's card: 56 px, radius 12, its border, fill and lift (web .z-recorder[data-docked])
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: 56,
              paddingVertical: 5,
              paddingStart: 5,
              paddingEnd: 5,
              borderRadius: radius.card,
              borderWidth: 1,
              borderColor: palette.borderSoft,
              backgroundColor: palette.field,
              shadowColor: palette.shadow,
              shadowOpacity: palette.dark ? 0.25 : 0.08,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 4 },
            }
          : {
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              marginBottom: 8,
              paddingVertical: 2,
              paddingHorizontal: 4,
              minHeight: 48,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: palette.borderSubtle,
              backgroundColor: palette.field,
            }
      }
    >
      {holding ? <LockPill /> : null}
      {holding ? null : (
      <Pressable
        testID="voice-discard"
        accessibilityRole="button"
        accessibilityLabel={t`Discard recording`}
        onPress={discard}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: radius.full,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? withAlpha(palette.danger, 0.12) : "transparent",
        })}
      >
        {({ pressed }) => <Icon name="trash" size="menu" color={pressed ? palette.danger : palette.muted} />}
      </Pressable>
      )}

      {active ? (
        <>
          <Dot paused={state !== "recording"} />
          <RText variant="caption" color={palette.fg} style={{ minWidth: 34, fontVariant: ["tabular-nums"] }} accessibilityLiveRegion="none">
            {mediaTime(seconds)}
          </RText>
          {holding ? (
            <SlideHint rtl={rtl} />
          ) : (
            <View importantForAccessibility="no-hide-descendants" style={{ flex: 1, minWidth: 0, height: 26, flexDirection: "row", alignItems: "center", gap: 2 }}>
              {levels.map((level, i) => (
                <View key={i} style={{ flex: 1, minWidth: 2, maxWidth: 4, height: `${Math.round(level * 100)}%`, borderRadius: radius.bar, backgroundColor: withAlpha(palette.accent, 0.7) }} />
              ))}
            </View>
          )}
          {state === "limit" || state === "stopped" ? (
            <RText variant="small" color={palette.muted}>
              {state === "limit" ? t`Limit reached` : t`Recording stopped`}
            </RText>
          ) : null}
        </>
      ) : (
        <View style={{ flex: 1, gap: 4, paddingVertical: 8 }} accessibilityRole="text" accessibilityLiveRegion="polite">
          <RText variant="small" color={palette.muted}>
            {state === "starting"
              ? t`Starting the microphone…`
              : state === "blocked"
                ? t`Microphone access is blocked. Allow it in your phone's settings to record.`
                : state === "in-call"
                  ? t`Voice messages can't be recorded during a call.`
                  : t`The microphone could not be started.`}
          </RText>
          {state === "blocked" ? (
            <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
              <RText variant="small" weight="semibold" color={palette.link}>
                {t`Open settings`}
              </RText>
            </Pressable>
          ) : null}
        </View>
      )}

      {holding ? (
        // under the finger: the microphone, lit while it records
        <View style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 40, height: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: palette.accent }}>
            <Icon name="microphone" size="menu" color={palette.onAccent} />
          </View>
        </View>
      ) : (
      <Pressable
        testID="voice-send"
        accessibilityRole="button"
        accessibilityLabel={t`Send voice message`}
        accessibilityState={{ disabled: !active }}
        disabled={!active}
        onPress={() => void finish()}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: active ? 1 : 0.4 }}
      >
        {({ pressed }) => (
          <View style={{ width: 32, height: 32, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? palette.accentPressed : palette.accent }}>
            <Icon name="paper-plane-tilt" size="menu" color={palette.onAccent} />
          </View>
        )}
      </Pressable>
      )}
    </Reanimated.View>
  );
}

const HELD_RETENTION = { top: 2000, bottom: 2000, left: 2000, right: 2000 };

/**
 * The microphone button for the composer: a tap opens the recorder
 * (as the web), a long press records while held and sends on release;
 * while held, a slide to the start of the line throws it away and a slide
 * up locks it (it records on, with Send and Discard).
 * Keep it mounted while recording so the release reaches it.
 */
export function VoiceRecordButton({
  onStart,
  onRelease,
  disabled,
}: {
  /** "tap": the bar stays until Send or Discard; "hold": `held` is true until release */
  onStart: (mode: "tap" | "hold") => void;
  /** the finger left the button after a hold */
  onRelease: () => void;
  disabled?: boolean;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const holding = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const rtl = i18n.locale === "ar";
  return (
    <Pressable
      testID="composer-record-voice"
      accessibilityRole="button"
      accessibilityLabel={t`Record a voice message`}
      disabled={disabled}
      onPress={() => onStart("tap")}
      onPressIn={(event) => {
        origin.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
      }}
      onLongPress={() => {
        holding.current = true;
        holdDx.set(0);
        holdDy.set(0);
        setHoldPhase("held");
        onStart("hold");
      }}
      delayLongPress={250}
      // a held finger may wander far (to cancel or lock): the press lasts until it lifts
      pressRetentionOffset={HELD_RETENTION}
      onTouchMove={(event) => {
        if (!holding.current || !origin.current) return;
        const dx = event.nativeEvent.pageX - origin.current.x;
        const dy = event.nativeEvent.pageY - origin.current.y;
        holdDx.set(dx);
        holdDy.set(dy);
        const before = readHold();
        const next = nextHoldPhase(before, dx, dy, rtl);
        if (next === before) return;
        if (next === "locked") haptics.medium();
        else if (next === "cancel") haptics.warning();
        setHoldPhase(next);
      }}
      onPressOut={() => {
        if (!holding.current) return;
        holding.current = false;
        onRelease();
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
        backgroundColor: pressed ? palette.navSelected : "transparent",
      })}
    >
      <Icon name="microphone" size="xl" color={palette.iconMuted} />
    </Pressable>
  );
}
