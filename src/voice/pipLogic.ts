/**
 * Which shared screen the picture-in-picture window shows (like a video app
 * that keeps playing small when you leave it). Pure, so it is unit tested.
 *
 * - Only someone else's share: your own screen is in front of you already.
 * - The share shown large in the call (the one the person chose) first,
 *   else the first one in call order.
 * - No share: no small window.
 */
export function pipShare(remoteShares: readonly string[], shownLarge: string | undefined): string | undefined {
  if (shownLarge && remoteShares.includes(shownLarge)) return shownLarge;
  return remoteShares[0];
}

/** The window's shape from the video's size; a screen's usual 16:9 until the size is known */
export function pipShape(size: { width: number; height: number } | undefined): { width: number; height: number } {
  if (!size || size.width <= 0 || size.height <= 0) return { width: 16, height: 9 };
  // a whole-number ratio near the video's own, small enough for Android's Rational
  const scale = Math.max(size.width, size.height) / 1000;
  return { width: Math.max(1, Math.round(size.width / scale)), height: Math.max(1, Math.round(size.height / scale)) };
}
