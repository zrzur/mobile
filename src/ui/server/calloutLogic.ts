/**
 * The "New unreads" / "N new mentions" pill over the channel list (web:
 * navigation/UnreadCallout.tsx). Pure, so the list and the tests share it.
 *
 * Rows with a mention count before plain unread rows: while one of them is
 * on screen there is no pill; else the pill points at the ones scrolled off
 * above (first) or below, and a tap scrolls to the nearest of them.
 */

/** One unread row of the list, by its index in the list's data */
export type UnreadRow = { index: number; mentions: number };

export type Callout = { direction: "above" | "below"; mentions: number };

/** The rows of the list that is drawn on screen, first to last (inclusive) */
export type Visible = { first: number; last: number };

type Side = "above" | "onScreen" | "below";

const sideOf = (index: number, visible: Visible): Side => (index < visible.first ? "above" : index > visible.last ? "below" : "onScreen");

/** Mentioned rows when there are any, else every unread row */
function relevant(rows: UnreadRow[]): UnreadRow[] {
  const mentioned = rows.filter((row) => row.mentions > 0);
  return mentioned.length ? mentioned : rows;
}

/** The pill to show, if any; undefined while nothing has been measured */
export function calloutFor(rows: UnreadRow[], visible: Visible | undefined): Callout | undefined {
  if (!visible) return undefined;
  const list = relevant(rows);
  if (list.some((row) => sideOf(row.index, visible) === "onScreen")) return undefined;
  const above = list.filter((row) => sideOf(row.index, visible) === "above");
  const below = list.filter((row) => sideOf(row.index, visible) === "below");
  const offScreen = above.length ? above : below;
  if (!offScreen.length) return undefined;
  return { direction: above.length ? "above" : "below", mentions: offScreen.reduce((total, row) => total + row.mentions, 0) };
}

/** The row a tap on the pill scrolls to: the nearest one on the pill's side */
export function jumpTarget(rows: UnreadRow[], visible: Visible | undefined, callout: Callout | undefined): number | undefined {
  if (!visible || !callout) return undefined;
  const candidates = relevant(rows)
    .filter((row) => sideOf(row.index, visible) === callout.direction)
    .map((row) => row.index)
    .sort((a, b) => a - b);
  return callout.direction === "above" ? candidates.at(-1) : candidates.at(0);
}

/** The range of indexes in a list's viewable items (FlashList onViewableItemsChanged) */
export function visibleRange(items: { index?: number | null; isViewable?: boolean }[]): Visible | undefined {
  let first = Infinity;
  let last = -Infinity;
  for (const item of items) {
    if (item.isViewable === false || typeof item.index !== "number") continue;
    first = Math.min(first, item.index);
    last = Math.max(last, item.index);
  }
  return Number.isFinite(first) ? { first, last } : undefined;
}
