/**
 * The numbers behind ZoomableImage and the viewer's swipe to close (pure
 * worklets, unit tested). Offsets are from the frame's centre, in px.
 */

/** The most it zooms in */
export const MAX_SCALE = 5;
/** Double tap zooms to this */
export const TAP_SCALE = 2.5;
/** Past MAX_SCALE (and under 1) a pinch gives way only this much */
export const PINCH_GIVE = 0.25;
/** A swipe down this far (px) or this fast (px/s) closes the viewer */
export const CLOSE_DRAG = 120;
export const CLOSE_FLING = 900;

/** The picture's drawn size inside the frame ("contain"); the frame itself while the picture's size is unknown */
export function fitted(imageWidth: number, imageHeight: number, frameWidth: number, frameHeight: number) {
  "worklet";
  if (!imageWidth || !imageHeight) return { width: frameWidth, height: frameHeight };
  const k = Math.min(frameWidth / imageWidth, frameHeight / imageHeight);
  return { width: imageWidth * k, height: imageHeight * k };
}

/** How far the picture may move along one axis at a scale: its zoomed size past the frame, halved */
export function panLimit(picture: number, frame: number, scale: number) {
  "worklet";
  return Math.max(0, (picture * scale - frame) / 2);
}

/** An offset kept within the limit */
export function clampPan(value: number, limit: number) {
  "worklet";
  return Math.min(limit, Math.max(-limit, value));
}

/** A pinch's scale: free between 1 and MAX_SCALE, giving way a little past either end */
export function pinchScale(raw: number) {
  "worklet";
  if (raw > MAX_SCALE) return MAX_SCALE + (raw - MAX_SCALE) * PINCH_GIVE;
  if (raw < 1) return 1 - (1 - raw) * PINCH_GIVE;
  return raw;
}

/** The scale a pinch settles at when the fingers lift */
export function settleScale(scale: number) {
  "worklet";
  return Math.min(MAX_SCALE, Math.max(1, scale));
}

/**
 * Where to move the picture so the point tapped (`at`, from the frame's
 * centre, at 1×) stays under the finger at `scale`, within the limit.
 */
export function zoomOffset(at: number, scale: number, limit: number) {
  "worklet";
  return clampPan(-at * (scale - 1), limit);
}

/** Whether a swipe down at 1× closes the viewer */
export function closesViewer(dy: number, velocityY: number) {
  "worklet";
  return dy > CLOSE_DRAG || (dy > 24 && velocityY > CLOSE_FLING);
}
