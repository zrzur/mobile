/**
 * The animation editor at work (web: the Motion store's resolve/play): which
 * parts' settings are in effect, and the hooks that play them.
 *
 * The editor is in effect only while animations play ("Use animations" on,
 * or Automatic on a strong device) and motion is not reduced. Otherwise
 * every part keeps the motion it always had (pages push, sheets slide,
 * reduced motion fades), and the hooks here do nothing.
 */
import * as Device from "expo-device";
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { Easing, type EasingFunction, type EasingFunctionFactory, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";

import { isRTL } from "./direction";
import { useReduceMotion } from "./motion";
import { motionAreasNow, useMotionAreas } from "./motionPrefs";
import { type AreaSettings, type MotionArea, type MotionEasing, type Pose, type ResolvedMotion, animationsActive, EASING_POINTS, hiddenPose, poseAt, resolveMotion, SHOWN } from "./motionPresets";

/** A device with 4 GB or more counts as strong enough for animations (web isLowPowerDevice) */
export const STRONG_DEVICE = (Device.totalMemory ?? 0) >= 4 * 1024 ** 3;

/** The last status a screen saw, for event handlers outside React (a deleted message) */
let liveInEffect = false;

export function useMotionStatus(): { active: boolean; reduced: boolean; inEffect: boolean } {
  const { appearance } = useTheme();
  const reduced = useReduceMotion();
  const active = animationsActive(appearance.animations, STRONG_DEVICE);
  const inEffect = active && !reduced;
  useEffect(() => {
    liveInEffect = inEffect;
  }, [inEffect]);
  return { active, reduced, inEffect };
}

/** A part's settings while the editor is in effect; undefined keeps the part's own motion */
export function useAreaMotion(area: MotionArea): AreaSettings | undefined {
  const areas = useMotionAreas();
  const { inEffect } = useMotionStatus();
  return inEffect ? areas[area] : undefined;
}

/** What a part plays for a phase now, outside React; undefined: nothing (or the editor is not in effect) */
export function motionNow(area: MotionArea, phase: "enter" | "exit"): ResolvedMotion | undefined {
  return liveInEffect ? resolveMotion(motionAreasNow()[area], phase) : undefined;
}

/** The web's speed curve as a Reanimated easing */
export function easingOf(easing: MotionEasing): EasingFunction | EasingFunctionFactory {
  const p = EASING_POINTS[easing];
  return p ? Easing.bezier(p[0], p[1], p[2], p[3]) : Easing.linear;
}

/** withTiming's config for a resolved motion */
export function timingOf(motion: ResolvedMotion) {
  return { duration: motion.duration, easing: easingOf(motion.easing) };
}

/**
 * Rows that should animate (a message that just arrived, the channels of a
 * category that just opened) and rows on their way out, by key. A row
 * takes its "enter" mark once, when it mounts; "exit" stays until the row's
 * owner removes it.
 */
const marks = new Map<string, "enter" | "exit">();
const markListeners = new Set<() => void>();
const emitMarks = () => {
  for (const fn of markListeners) fn();
};
const subscribeMarks = (fn: () => void) => {
  markListeners.add(fn);
  return () => {
    markListeners.delete(fn);
  };
};

/** Mark a row to play its part's opening as it appears (only while the editor is in effect) */
export function markEnter(area: MotionArea, key: string) {
  if (motionNow(area, "enter")) marks.set(key, "enter");
}

/**
 * Mark a row to play its part's closing. Returns how long to keep it before
 * removing it: 0 when nothing plays (remove it at once).
 */
export function markExit(area: MotionArea, key: string): number {
  const motion = motionNow(area, "exit");
  if (!motion) return 0;
  marks.set(key, "exit");
  emitMarks();
  return motion.duration + 40;
}

/** The row is gone: forget its mark and its last look */
export function clearMark(key: string) {
  kept.delete(key);
  if (marks.delete(key)) emitMarks();
}

/**
 * The last look of rows that may leave with an animation: a deleted
 * message is gone from the store at once, so its row draws this while it
 * fades out. Kept only while the part's closing would play, and only the
 * newest few.
 */
const kept = new Map<string, unknown>();
const KEPT_MAX = 200;

export function keepRow(area: MotionArea, key: string, node: unknown) {
  if (!motionNow(area, "exit")) return;
  kept.delete(key);
  kept.set(key, node);
  if (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value as string);
}

/** A leaving row's last look, if it has one */
export function keptRow(key: string): unknown {
  return marks.get(key) === "exit" ? kept.get(key) : undefined;
}

/** Whether a row is on its way out */
export function useLeaving(key: string | undefined): boolean {
  return useSyncExternalStore(
    subscribeMarks,
    () => !!key && marks.get(key) === "exit",
    () => false,
  );
}

/** The animated style for a pose part way (progress 0 hidden → 1 shown) */
function usePoseStyle(hidden: { get(): Pose }, progress: { get(): number }) {
  return useAnimatedStyle(() => {
    const p = poseAt(hidden.get(), progress.get());
    return {
      opacity: p.opacity,
      transform: [{ translateX: p.translateX }, { translateY: p.translateY }, { scale: p.scale }, { scaleY: p.scaleY }],
    };
  });
}

/**
 * A list row's opening and closing (messages, channel rows): give the
 * returned style to an Animated.View around the row. Rows are recycled by
 * the list, so the row's key decides: a new key shows at once unless it was
 * marked to enter.
 */
export function useRowMotion(area: MotionArea, key: string | undefined) {
  const settings = useAreaMotion(area);
  const leaving = useLeaving(key);
  const progress = useSharedValue(1);
  const hidden = useSharedValue<Pose>(SHOWN);

  useLayoutEffect(() => {
    if (!key) return;
    const marked = marks.get(key) === "enter";
    if (marked) marks.delete(key);
    const motion = marked && settings ? resolveMotion(settings, "enter") : undefined;
    if (!motion) {
      progress.set(1);
      return;
    }
    hidden.set(hiddenPose(motion.style, motion.direction, isRTL()));
    progress.set(0);
    progress.set(withTiming(1, timingOf(motion)));
    // only a new row decides; a settings change does not replay it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!leaving) return;
    const motion = settings ? resolveMotion(settings, "exit") : undefined;
    if (!motion) {
      progress.set(0);
      return;
    }
    hidden.set(hiddenPose(motion.style, motion.direction, isRTL()));
    progress.set(withTiming(0, timingOf(motion)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  return usePoseStyle(hidden, progress);
}

/**
 * A preview of one part (the editor's stage): plays the opening, then the
 * closing, with the real settings. Reduced motion shows a short fade (web
 * REDUCED_MAX_DURATION); animations off keep it still.
 */
export function usePreviewMotion() {
  const progress = useSharedValue(1);
  const hidden = useSharedValue<Pose>(SHOWN);
  const style = usePoseStyle(hidden, progress);
  const play = (motion: ResolvedMotion | undefined, phase: "enter" | "exit", reduced: boolean) => {
    const to = phase === "enter" ? 1 : 0;
    if (!motion) {
      progress.set(to);
      return 0;
    }
    if (reduced) {
      hidden.set({ ...SHOWN, opacity: 0 });
      const duration = Math.min(motion.duration, 120);
      if (phase === "enter") progress.set(0);
      progress.set(withTiming(to, { duration, easing: Easing.linear }));
      return duration;
    }
    hidden.set(hiddenPose(motion.style, motion.direction, isRTL()));
    if (phase === "enter") progress.set(0);
    progress.set(withTiming(to, timingOf(motion)));
    return motion.duration;
  };
  return { style, play, progress };
}
