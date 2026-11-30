/**
 * Where the last long press landed, so a menu it opens can appear there on
 * a wide screen (web: a context menu opens at the pointer on tablets and
 * desktops; phones get a sheet). PressableRow and ContextMenu note the
 * point; the Sheet takes it when it opens, if the press was a moment ago.
 */

/** A menu opened later than this after the press was not opened by it (ms) */
export const ANCHOR_TTL = 900;

let last: { x: number; y: number; at: number } | undefined;

export function notePress(x: number, y: number, now = Date.now()) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  last = { x, y, at: now };
}

/** The point of a long press made just now (once: it is used up) */
export function takeAnchor(now = Date.now()): { x: number; y: number } | undefined {
  const point = last;
  last = undefined;
  if (!point || now - point.at > ANCHOR_TTL) return undefined;
  return { x: point.x, y: point.y };
}

/**
 * Where a menu of `size` goes for a press at `point` inside a window of
 * `bounds` (physical left/top): under and after the finger when it fits,
 * else above it or before it, never past the `margin` from the edges.
 */
export function placeMenu(
  point: { x: number; y: number },
  size: { width: number; height: number },
  bounds: { width: number; height: number; top: number; bottom: number },
  margin = 8,
): { left: number; top: number } {
  const gap = 4;
  const maxLeft = bounds.width - size.width - margin;
  const left = point.x + gap <= maxLeft ? point.x + gap : Math.max(margin, Math.min(maxLeft, point.x - size.width - gap));
  const minTop = bounds.top + margin;
  const maxTop = bounds.height - bounds.bottom - size.height - margin;
  let top = point.y + gap;
  if (top > maxTop) top = point.y - size.height - gap;
  top = Math.max(minTop, Math.min(Math.max(minTop, maxTop), top));
  return { left: Math.round(left), top: Math.round(top) };
}
