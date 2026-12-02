/**
 * Motion: the one reduce-motion hook, the shared curves and the rules every
 * animation in the app follows.
 *
 * `useReduceMotion()` is true when the app setting says "Reduce", or when it
 * says "Follow device" and the phone asks for less motion. Every animation
 * reads it: movement and zoom become a short fade or nothing, and every
 * feature keeps working.
 *
 * The rules (one style everywhere):
 *
 * - Drag: the thing follows the finger in the same frame (a shared value
 *   set in the gesture's worklet, never React state). Past its limit it
 *   resists (`resist` in swipeMath). Letting go always settles with a
 *   spring that takes the finger's speed (`settle` below); a quick fling
 *   opens or closes (`flingOrHalf`). Haptics only at the decision point
 *   (`crossed`), never along the way. Gesture configs are memoised.
 * - Press: every button and row answers within 100 ms (PRESS_SPRING, or a
 *   highlight layer that fades in over 90 ms).
 * - Appear and disappear: bars, menus, sheets, toasts, badges and counts
 *   fade with a small movement (`useAppear` in appear.ts, which follows the
 *   animation editor for a MOTION_AREA when one is given). Nothing pops in
 *   or out.
 * - Durations (MOTION_MS): 150–250 ms for small things, up to 350 ms for
 *   screens and sheets. No animation makes the user wait.
 * - Reduce motion: no movement or zoom; a FADE_MS fade or nothing.
 * - Right to left: every direction mirrors in Arabic (logical offsets,
 *   start/end), and the back-swipe edge stays the system's (BACK_EDGE,
 *   `backEdgeSlop`).
 * - Speed: only transform and opacity (and colours) animate, never width,
 *   height, top or padding (those re-lay out the screen every frame on
 *   Android); idle list rows hold no shared values they do not need.
 */
import { useReducedMotion, withSpring, withTiming } from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";

export function useReduceMotion(): boolean {
  const { appearance } = useTheme();
  const device = useReducedMotion();
  if (appearance.reduceMotion === "reduce") return true;
  if (appearance.reduceMotion === "full") return false;
  return device;
}

/** Press feedback: quick and firm, no visible bounce */
export const PRESS_SPRING = { damping: 20, stiffness: 400, mass: 1 } as const;
/** Sheets and dialogs coming in or snapping, and anything let go after a drag (close to the iOS sheet curve) */
export const SHEET_SPRING = { damping: 28, stiffness: 300, mass: 1 } as const;
/** Short fades used instead of movement when motion is reduced */
export const FADE_MS = 160;

/** The app's durations (ms) */
export const MOTION_MS = {
  /** a press shows within this */
  press: 100,
  /** small things coming in (bars, chips, badges, toasts) */
  enter: 180,
  /** small things going away: a little quicker than they came */
  exit: 150,
  /** the longest a small thing may take */
  smallMax: 250,
  /** sheets and dialogs */
  sheet: 300,
  /** the longest a screen or sheet may take */
  screenMax: 350,
} as const;

/** A duration kept within the rules: small things 150–250 ms, screens and sheets up to 350 ms */
export function ruleDuration(ms: number, kind: "small" | "screen" = "small") {
  "worklet";
  if (kind === "screen") return Math.min(MOTION_MS.screenMax, Math.max(150, ms));
  return Math.min(MOTION_MS.smallMax, Math.max(150, ms));
}

/**
 * How a dragged thing settles when the finger lets go: a spring that
 * carries on with the finger's speed (`velocity`, in the value's units per
 * second), or a short ease with reduced motion. For any shared value
 * (offsets, positions, scales).
 */
export function settle(to: number, velocity: number, reduce: boolean) {
  "worklet";
  return reduce ? withTiming(to, { duration: FADE_MS }) : withSpring(to, { ...SHEET_SPRING, velocity });
}

/**
 * How long something thrown away should take to cover `distance` px: as fast
 * as the finger was going (`velocity`, px/s), within 120–250 ms, so a fling
 * leaves quickly and a slow let-go still glides.
 */
export function flingDuration(distance: number, velocity: number) {
  "worklet";
  const speed = Math.abs(velocity);
  if (speed < 1) return MOTION_MS.smallMax;
  return Math.min(MOTION_MS.smallMax, Math.max(120, (Math.abs(distance) / speed) * 1000));
}
