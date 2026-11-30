/**
 * The gallery's wall, as pure logic (web interface/designs/gallery.ts): the
 * kinds of tile, the rhythm they take turns in, paging and the try-on
 * helpers. The web's IntersectionObserver for animated tiles has no place on
 * a phone (lists draw what is on screen), so it is left out.
 */
import type { UserStyle } from "./style";

/** The kinds of tile on the wall; each has its own shape */
export type TileKind =
  | "look"
  | "frame"
  /** a frame around the whole profile card */
  | "card"
  | "plate"
  | "effect"
  | "paint"
  | "type"
  | "ink"
  | "mood"
  | "maker"
  | "open";

/** What the gallery is showing; the old addresses still lead here */
export type WallFilter =
  | "all"
  | "looks"
  | "decorations"
  | "nameplates"
  | "effects"
  | "frames"
  | "colours"
  | "name"
  | "community";

export const WALL_FILTERS: readonly WallFilter[] = [
  "all",
  "looks",
  "decorations",
  "nameplates",
  "effects",
  "frames",
  "colours",
  "name",
  "community",
];

/**
 * The kinds the gallery offers, in the web's order (designs/Home.tsx
 * kinds). Looks and Community are no kinds of their own any more (owner,
 * 2026-11-30: every design comes from the community); their old addresses
 * still open.
 */
export const GALLERY_KINDS: readonly WallFilter[] = [
  "all",
  "decorations",
  "nameplates",
  "effects",
  "frames",
  "colours",
  "name",
];

export const isWallFilter = (value: string | undefined): value is WallFilter =>
  !!value &&
  value !== "all" &&
  (WALL_FILTERS as readonly string[]).includes(value);

/**
 * The order the kinds take turns on the wall. Neighbours differ, so six
 * designs and six hundred read the same way: a mix, not rows of one thing.
 */
export const RHYTHM: TileKind[] = [
  "look",
  "frame",
  "frame",
  "plate",
  "maker",
  "effect",
  "card",
  "frame",
  "look",
  "type",
  "frame",
  "mood",
  "plate",
  "effect",
  "frame",
  "paint",
  "look",
  "frame",
  "ink",
  "plate",
  "frame",
  "open",
  "type",
];

/**
 * Weave lists of tiles into one wall. The rhythm repeats until every list
 * is empty; a kind that runs out is skipped. The order inside a kind stays.
 */
export function weave<T>(
  lists: Partial<Record<TileKind, T[]>>,
  rhythm: TileKind[] = RHYTHM,
): T[] {
  const left = new Map(
    Object.entries(lists).map(([kind, list]) => [kind, [...(list ?? [])]]),
  );
  const wall: T[] = [];
  let remaining = [...left.values()].reduce((sum, l) => sum + l.length, 0);
  while (remaining > 0) {
    for (const kind of rhythm) {
      const next = left.get(kind)?.shift();
      if (next === undefined) continue;
      wall.push(next);
      remaining--;
    }
    // kinds that are not in the rhythm still get shown
    if (![...left.keys()].some((kind) => rhythm.includes(kind as TileKind)))
      break;
    if (
      remaining > 0 &&
      ![...left.entries()].some(
        ([kind, list]) => list.length && rhythm.includes(kind as TileKind),
      )
    )
      break;
  }
  return wall;
}

/** One frame in five is shown huge, so the wall has a beat */
export const isGiantFrame = (index: number) => index % 5 === 0;

/** Every third nameplate runs edge to edge */
export const isPlateBand = (index: number) => index % 3 === 0;

/**
 * How many tiles a page shows: about two screens of the wall. The next page
 * comes only when asked for with "Show more", so a long list never grows
 * under the reader while they scroll.
 */
export const PAGE_TILES = 24;

/**
 * Fetch the next page of community designs once the page after this one
 * would not be full, so the press after next finds it already here
 */
export const needsMore = (
  visible: number,
  total: number,
  more: boolean,
  loading: boolean,
  page = PAGE_TILES,
) => more && !loading && visible + page > total;

/**
 * What the foot of a paged list shows: the button, the button waiting for
 * the server, a plain end line after a list longer than a page, or nothing
 */
export type MoreState = "more" | "loading" | "end" | "none";

export function moreState(
  visible: number,
  total: number,
  more: boolean,
  loading: boolean,
  page = PAGE_TILES,
): MoreState {
  // before the first page arrives the list shows its own placeholders
  if (total === 0) return "none";
  if (visible < total) return "more";
  if (loading) return "loading";
  if (more) return "more";
  return total > page ? "end" : "none";
}

/** What a tile puts on you */
export type Wear = Partial<UserStyle>;

/** Whether a tile's pieces are all on the person right now */
export function isOn(style: UserStyle, wear: Wear) {
  return Object.entries(wear).every(([key, value]) => {
    const current = style[key as keyof UserStyle];
    if (value === undefined) return true;
    return Array.isArray(value)
      ? (current as string[] | undefined)?.join() === value.join()
      : current === value;
  });
}

/** The same piece taken off again: a second tap on a tile */
export function takenOff(wear: Wear): Wear {
  return Object.fromEntries(
    Object.keys(wear).map((key) => [key, undefined]),
  ) as Wear;
}

/** The same small number for the same design, wherever it is in a list (web steady) */
export function steady(id: string, size: number) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(hash) % Math.max(size, 1);
}

/**
 * Ready looks put together from the designs there are (web composeLooks):
 * each takes one of the team's looks (profile colours, a name font and
 * colour) and dresses it with a decoration, a nameplate, a profile frame and
 * an effect, each kind taken in turn from its list (most worn first), so no
 * two looks are alike. A kind with nothing in it is simply left out.
 */
export function composeLooks(
  bases: Wear[],
  parts: {
    decorations: Wear[];
    nameplates: Wear[];
    frames: Wear[];
    effects: Wear[];
  },
  count: number,
): Wear[] {
  const kinds = [
    parts.decorations,
    parts.nameplates,
    parts.frames,
    parts.effects,
  ];
  // nothing to dress a look with: the team's looks already stand alone
  if (!bases.length || !kinds.some((list) => list.length)) return [];
  return Array.from({ length: count }, (_, i) => {
    const look: Wear = { ...bases[i % bases.length] };
    for (const list of kinds)
      if (list.length) Object.assign(look, list[i % list.length]);
    return look;
  });
}
