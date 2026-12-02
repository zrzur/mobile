/**
 * The numbers behind SwipeRow (pure worklets, unit tested). Offsets are
 * "logical": positive = the row moved toward the end side (start actions
 * show), negative = toward the start side (end actions show). The view
 * mirrors them in RTL.
 */

/** Width of one action button (px) */
export const ACTION_WIDTH = 76;
/** Past this share of the row's width a full swipe commits the edge action */
export const FULL_SWIPE = 0.55;
/** Fling speed (px/s) that opens or closes */
export const SWIPE_FLING = 600;
/** Edge band (px) left to the system back-swipe */
export const BACK_EDGE = 24;

// ----- shared drag rules (rows, cards, pills, sheets) -----

/**
 * Rubber band past a limit: free up to `limit`, then each extra pixel moves
 * `factor` of a pixel, and never beyond `max` when given. Works on either
 * side of 0 (the limit is a distance).
 */
export function resist(value: number, limit: number, factor = 0.35, max?: number) {
  "worklet";
  const distance = Math.abs(value);
  let out = distance <= limit ? distance : limit + (distance - limit) * factor;
  if (max !== undefined) out = Math.min(max, out);
  return value < 0 ? -out : out;
}

/**
 * Whether a released drag ends open: a quick fling decides on its own
 * (toward open opens, away closes); otherwise past half of `openAt`.
 * `offset` and `velocity` are measured toward open (positive = more open).
 */
export function flingOrHalf(offset: number, velocity: number, openAt: number, fling = SWIPE_FLING) {
  "worklet";
  if (velocity > fling) return true;
  if (velocity < -fling) return false;
  return offset > openAt / 2;
}

/** True only on the frame a drag crosses a decision point (the one haptic), not while it stays past it */
export function crossed(wasPast: boolean, isPast: boolean) {
  "worklet";
  return isPast && !wasPast;
}

/**
 * The hitSlop that keeps a horizontal drag off the back-swipe edge: the
 * first BACK_EDGE px on the left in English, on the right in Arabic.
 */
export function backEdgeSlop(rtl: boolean): { left: number } | { right: number } {
  "worklet";
  return rtl ? { right: -BACK_EDGE } : { left: -BACK_EDGE };
}

/** Logical offset from a screen translation */
export function logicalOffset(translationX: number, rtl: boolean) {
  "worklet";
  return rtl ? -translationX : translationX;
}

/** Where the row is drawn: free inside the open widths, resisting past them, stuck without actions */
export function swipeOffset(raw: number, startWidth: number, endWidth: number, rowWidth: number, fullStart: boolean, fullEnd: boolean) {
  "worklet";
  if (raw > 0) {
    if (!startWidth) return 0;
    return resist(raw, fullStart ? rowWidth : startWidth, 0.2);
  }
  if (!endWidth) return 0;
  return resist(raw, fullEnd ? rowWidth : endWidth, 0.2);
}

/** True while letting go would run the edge action */
export function fullSwipeArmed(offset: number, rowWidth: number) {
  "worklet";
  return rowWidth > 0 && Math.abs(offset) >= rowWidth * FULL_SWIPE;
}

/** Where a released row settles: the start-open width, the end-open width (negative), or 0 */
export function settleSwipe(offset: number, velocity: number, startWidth: number, endWidth: number) {
  "worklet";
  if (offset > 0 && startWidth) {
    if (velocity > SWIPE_FLING) return startWidth;
    if (velocity < -SWIPE_FLING) return 0;
    return offset > startWidth / 2 ? startWidth : 0;
  }
  if (offset < 0 && endWidth) {
    if (velocity < -SWIPE_FLING) return -endWidth;
    if (velocity > SWIPE_FLING) return 0;
    return -offset > endWidth / 2 ? -endWidth : 0;
  }
  return 0;
}


/**
 * Where a SwipeRow tray is drawn (translateX, px): each tray is as wide as
 * the row and waits just past its edge; the row's offset slides that much
 * of it in. `side` is the tray's edge ("start": shows for a positive
 * offset); the result is a screen translation (mirrored in Arabic).
 */
export function trayShift(offset: number, rowWidth: number, side: "start" | "end", rtl: boolean) {
  "worklet";
  const shown = Math.min(rowWidth, Math.max(0, side === "start" ? offset : -offset));
  const logical = side === "start" ? -(rowWidth - shown) : rowWidth - shown;
  return rtl ? -logical : logical;
}
