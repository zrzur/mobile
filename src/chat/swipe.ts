/**
 * Swipe a message sideways to reply (web: swipeToReply.ts). The pull goes
 * toward the start side (left in English, right in Arabic):
 *
 *   12 px  the gesture starts; from there the row follows the finger 1:1
 *   0–64   the reply arrow fades in and grows
 *   64 px  armed: the arrow turns accent and pops, one light buzz
 *   64–88  the row resists, and stops at 88
 *   let go the row springs back with the finger's speed; armed: reply
 */

export const PULL_START = 12;
export const PULL_ARMED = 64;
export const PULL_MAX = 88;
/**
 * More up-or-down movement than this before the pull starts: it is a scroll.
 * A thumb swiping sideways drifts up or down on its arc; at 10 px most real
 * swipes turned into a scroll and the reply never came (owner, 2026-12-03).
 */
export const SCROLL_SLOP = 20;

/** How far the row is drawn for a pull: 1:1, then harder and harder */
export function rowOffset(pull: number) {
  "worklet";
  if (pull <= 0) return 0;
  if (pull <= PULL_ARMED) return pull;
  return Math.min(PULL_MAX, PULL_ARMED + (pull - PULL_ARMED) * 0.35);
}

/** How far the finger went in the reply direction (px, never negative) */
export function pullDistance(translationX: number, rtl: boolean) {
  "worklet";
  return Math.max(0, rtl ? translationX : -translationX);
}

/**
 * The pull measured from where the gesture started (`startX`: the
 * translation when it became active, about PULL_START), so the row does
 * not jump by the slop at the start and then follows the finger 1:1.
 */
export function pullSince(translationX: number, startX: number, rtl: boolean) {
  "worklet";
  return pullDistance(translationX - startX, rtl);
}

/** The finger's speed along the pull (px/s, positive = further into the pull) */
export function pullVelocity(velocityX: number, rtl: boolean) {
  "worklet";
  return rtl ? velocityX : -velocityX;
}

/** Whether a drawn offset is far enough to reply on letting go */
export function pullArmed(offset: number) {
  "worklet";
  return offset >= PULL_ARMED;
}

/** The reply arrow at a drawn offset: 0 → 1 up to the armed point (opacity and growth) */
export function arrowProgress(offset: number) {
  "worklet";
  return Math.max(0, Math.min(1, offset / PULL_ARMED));
}
