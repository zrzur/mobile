/**
 * The numbers behind ReorderList (pure worklets, unit tested): rows of one
 * height (`pitch`: the row and the gap under it) are dragged by a handle.
 */

/** The slot a row dragged `dy` px from its own place lands in */
export function dropSlot(from: number, dy: number, pitch: number, count: number) {
  "worklet";
  if (pitch <= 0 || count <= 0) return from;
  return Math.min(count - 1, Math.max(0, from + Math.round(dy / pitch)));
}

/** How far row `index` moves aside while row `from` is held over slot `to` (0 when nothing is held) */
export function makeWay(index: number, from: number, to: number, pitch: number) {
  "worklet";
  if (from < 0 || index === from) return 0;
  if (from < to && index > from && index <= to) return -pitch;
  if (to < from && index >= to && index < from) return pitch;
  return 0;
}
