/**
 * Appear and disappear: how small things come and go (bars, chips, menus,
 * toasts, badges, counts). They fade in rising a few px and fade out
 * sinking half as far, a little quicker; with reduced motion they only
 * fade. Given a MOTION_AREA, the animation editor's settings for it are used
 * while the editor is in effect (a style of "none" shows and hides at once).
 *
 *   const appear = useAppear();            // or useAppear({ area: "popouts" })
 *   {open ? <Animated.View entering={appear.entering} exiting={appear.exiting}>…</Animated.View> : null}
 *
 * The plan is plain data (unit tested); `useAppear` turns it into
 * Reanimated layout animations once per change.
 */
import { type ComponentProps, useMemo } from "react";
import type Animated from "react-native-reanimated";
import { Easing, FadeIn, FadeOut, Keyframe } from "react-native-reanimated";

import { isRTL } from "./direction";
import { FADE_MS, MOTION_MS, useReduceMotion } from "./motion";
import { hiddenPose, type MotionArea, type MotionEasing, type Pose, resolveMotion, SHOWN, type AreaSettings } from "./motionPresets";
import { easingOf, useAreaMotion } from "./useMotion";

export type AppearOptions = {
  /** follow the animation editor's settings for this part */
  area?: MotionArea;
  /** how far it rises as it comes in (px; default 6) */
  rise?: number;
  /** ms in (default MOTION_MS.enter) */
  enterMs?: number;
  /** ms out (default MOTION_MS.exit) */
  exitMs?: number;
};

/** One phase: from `from` to `to` over `duration` ms; null plays nothing (shows or hides at once) */
export type AppearPhase = { from: Pose; to: Pose; duration: number; easing: MotionEasing | "out" | "in" } | null;

/**
 * What coming in and going out look like. `settings` is the editor's
 * settings for the part while it is in effect (else undefined).
 */
export function appearPlan(reduce: boolean, settings: AreaSettings | undefined, options: AppearOptions = {}, rtl = false): { enter: AppearPhase; exit: AppearPhase } {
  const hidden = { ...SHOWN, opacity: 0 };
  if (reduce) {
    // no movement, a short fade (web REDUCED_MAX_DURATION is shorter still)
    return { enter: { from: hidden, to: SHOWN, duration: FADE_MS, easing: "linear" }, exit: { from: SHOWN, to: hidden, duration: FADE_MS, easing: "linear" } };
  }
  if (settings) {
    const enter = resolveMotion(settings, "enter");
    const exit = resolveMotion(settings, "exit");
    return {
      enter: enter ? { from: hiddenPose(enter.style, enter.direction, rtl), to: SHOWN, duration: enter.duration, easing: enter.easing } : null,
      exit: exit ? { from: SHOWN, to: hiddenPose(exit.style, exit.direction, rtl), duration: exit.duration, easing: exit.easing } : null,
    };
  }
  const rise = options.rise ?? 6;
  return {
    enter: { from: { ...hidden, translateY: rise }, to: SHOWN, duration: options.enterMs ?? MOTION_MS.enter, easing: "out" },
    exit: { from: SHOWN, to: { ...hidden, translateY: rise / 2 }, duration: options.exitMs ?? MOTION_MS.exit, easing: "in" },
  };
}

/** A pose as keyframe values (every transform listed, so the frames line up) */
export function poseFrame(p: Pose) {
  return {
    opacity: p.opacity,
    transform: [{ translateX: p.translateX }, { translateY: p.translateY }, { scale: p.scale }, { scaleY: p.scaleY }],
  };
}

const isFadeOnly = (a: Pose, b: Pose) => a.translateX === b.translateX && a.translateY === b.translateY && a.scale === b.scale && a.scaleY === b.scaleY;

function easing(name: NonNullable<AppearPhase>["easing"]) {
  if (name === "out") return Easing.out(Easing.cubic);
  if (name === "in") return Easing.in(Easing.cubic);
  return easingOf(name);
}

/** A planned phase as a Reanimated layout animation (undefined: none) */
type LayoutAnimation = ComponentProps<typeof Animated.View>["entering"];

function layoutAnimation(phase: AppearPhase, kind: "enter" | "exit"): LayoutAnimation {
  if (!phase) return undefined;
  // a plain fade: the built-in one is lighter than a keyframe
  if (isFadeOnly(phase.from, phase.to) && phase.easing === "linear") return (kind === "enter" ? FadeIn : FadeOut).duration(phase.duration);
  return new Keyframe({
    0: poseFrame(phase.from),
    100: { ...poseFrame(phase.to), easing: easing(phase.easing) as never },
  }).duration(phase.duration);
}

/** `entering` and `exiting` for an Animated.View that comes and goes, by the rules */
export function useAppear(options: AppearOptions = {}) {
  const reduce = useReduceMotion();
  const settings = useAreaMotion(options.area ?? "popouts");
  const own = options.area ? settings : undefined;
  const { rise, enterMs, exitMs } = options;
  const rtl = isRTL();
  return useMemo(() => {
    const plan = appearPlan(reduce, own, { rise, enterMs, exitMs }, rtl);
    return { entering: layoutAnimation(plan.enter, "enter"), exiting: layoutAnimation(plan.exit, "exit") };
  }, [reduce, own, rise, enterMs, exitMs, rtl]);
}
