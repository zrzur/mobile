/**
 * The wall's grid (web Wall.tsx `Grid` and `TileBase`): 12 columns on a wide
 * screen, 6 below 900 px, rows of 92 px with 8 px gaps, filled the way CSS
 * `grid-auto-flow: dense` fills them. Each kind of tile has its own shape; on
 * a phone (600 px and less) every tile is the width of the page, one under
 * the other (owner, 2026-11-17), and the placeholders take these shapes.
 * Wider, the wall is the web's masonry (lanesFor, laneOf, packWall below).
 * Pure, so the shapes are tested.
 */
import type { TileKind } from "./gallery";

export const ROW = 92;
export const GAP = 8;

/** A tile's shape, or a placeholder's */
export type Shape = TileKind | "holder-big" | "holder-wide" | "holder";

export const columnsFor = (width: number) => (width >= 900 ? 12 : 6);

/** How many columns and rows a tile takes at this window width */
export function spanOf(
  shape: Shape,
  big: boolean,
  width: number,
): { cols: number; rows: number } {
  const columns = columnsFor(width);
  const phone = width <= 600;
  const wide = width >= 900;
  const span = (cols: number, rows: number) => ({
    cols: phone ? columns : Math.min(cols, columns),
    rows,
  });
  switch (shape) {
    case "paint":
      return { cols: columns, rows: 3 };
    case "mood":
      return span(6, 3);
    case "maker":
      return span(3, 2);
    case "look":
      return span(wide ? 3 : 6, 3);
    case "effect":
      return span(3, 4);
    case "card":
      return span(4, 6);
    case "frame":
      return big ? span(6, 4) : span(3, 2);
    case "plate":
      return span(wide ? 4 : 6, 2);
    case "type":
      return span(wide ? 4 : 6, 1);
    case "ink":
      return span(3, 1);
    case "holder-big":
      return span(6, 4);
    case "holder-wide":
      return span(6, 1);
    default:
      return span(3, 2);
  }
}

export type Placed = { x: number; y: number; width: number; height: number };

/**
 * Place tiles of the given spans on a grid `columns` wide, `dense`: each tile
 * goes into the first free spot from the top, so a small tile fills a hole
 * a large one left. Returns pixel boxes and the height of the whole grid.
 */
export function packGrid(
  spans: { cols: number; rows: number }[],
  columns: number,
  width: number,
  row = ROW,
  gap = GAP,
): { boxes: Placed[]; height: number } {
  const colWidth = (width - gap * (columns - 1)) / columns;
  const taken: boolean[][] = [];
  const free = (r: number, c: number, cols: number, rows: number) => {
    for (let y = r; y < r + rows; y++)
      for (let x = c; x < c + cols; x++) if (taken[y]?.[x]) return false;
    return true;
  };
  let bottom = 0;
  const boxes = spans.map(({ cols: wanted, rows }) => {
    const cols = Math.max(1, Math.min(wanted, columns));
    let r = 0;
    let c = 0;
    search: for (r = 0; ; r++) {
      for (c = 0; c + cols <= columns; c++)
        if (free(r, c, cols, rows)) break search;
    }
    for (let y = r; y < r + rows; y++) {
      taken[y] ??= [];
      for (let x = c; x < c + cols; x++) taken[y][x] = true;
    }
    bottom = Math.max(bottom, r + rows);
    return {
      x: c * (colWidth + gap),
      y: r * (row + gap),
      width: cols * colWidth + (cols - 1) * gap,
      height: rows * row + (rows - 1) * gap,
    };
  });
  return { boxes, height: bottom ? bottom * row + (bottom - 1) * gap : 0 };
}

/*
 * Wider than a phone the wall is the web's masonry (Wall.tsx Grid and
 * pack.ts watchWall): lanes about 220 px wide or more, as many as the wall's
 * own width holds, each tile as tall as what is in it and put where the wall
 * is lowest; a giant frame takes two lanes from three on, and the colour
 * band runs across the whole wall.
 */

/** Lanes of tiles a wall this wide holds (web Grid's container queries, 3 grid columns a lane) */
export const lanesFor = (wall: number) =>
  wall >= 1500 ? 5 : wall >= 940 ? 4 : wall >= 700 ? 3 : wall >= 440 ? 2 : 1;

/** The height of a fixed piece the web gives `rows` grid rows of 2 px (8 px gaps) */
const rowsPx = (rows: number) => rows * 2 + (rows - 1) * GAP;

/** A piece of the masonry: the lanes it covers ("full": the whole wall), its height if fixed */
export type LanePiece = { span: number | "full"; fixed?: number };

export function laneOf(shape: Shape, big: boolean, lanes: number): LanePiece {
  const two = lanes >= 3 ? 2 : 1;
  switch (shape) {
    case "paint":
      return { span: "full", fixed: rowsPx(30) };
    case "maker":
      return { span: 1, fixed: rowsPx(20) };
    case "mood":
      return { span: 1, fixed: rowsPx(28) };
    case "holder-big":
      return { span: two, fixed: rowsPx(40) };
    case "holder-wide":
      return { span: two, fixed: rowsPx(10) };
    case "holder":
      return { span: 1, fixed: rowsPx(20) };
    case "frame":
      return { span: big ? two : 1 };
    default:
      return { span: 1 };
  }
}

/** One piece to place: lanes it covers and its height (with the gap under it) */
export type PackItem = { span: number | "full"; rows: number };
/** Where a piece went: its first lane and its top */
export type PackSpot = { col: number; row: number };

/** How uneven the lanes may be under a band before it goes in (web LEVEL_PX) */
const LEVEL = 60;
/** How many tiles may move up past a band to level the wall under it (web BAND_WAIT) */
const BAND_WAIT = 12;

/**
 * Place every piece, in order, where the wall is lowest (web pack.ts
 * packWall). A band across the whole wall waits for the tiles after it to
 * level the lanes (up to BAND_WAIT of them), so it never leaves holes above.
 */
export function packWall(
  items: PackItem[],
  cols: number,
  level = LEVEL,
): PackSpot[] {
  const heights = new Array<number>(cols).fill(0);
  const spots: PackSpot[] = new Array(items.length);
  const spread = () => Math.max(...heights) - Math.min(...heights);
  const spanOfItem = (item: PackItem) =>
    item.span === "full" ? cols : Math.max(1, Math.min(cols, item.span));
  const isBand = (item: PackItem) => item.span === "full" || item.span >= cols;
  const place = (i: number) => {
    const span = spanOfItem(items[i]);
    const top = (c: number) => {
      let high = 0;
      for (let k = c; k < c + span; k++) high = Math.max(high, heights[k]);
      return high;
    };
    let col = 0;
    let row = Infinity;
    for (let c = 0; c + span <= cols; c++) {
      const here = top(c);
      if (here < row) {
        row = here;
        col = c;
      }
    }
    for (let c = col; c < col + span; c++) heights[c] = row + items[i].rows;
    spots[i] = { col, row };
  };
  let waiting: { index: number; waited: number }[] = [];
  const release = (all = false) => {
    const go = waiting.filter(
      (band) => all || spread() <= level || band.waited >= BAND_WAIT,
    );
    if (!go.length) return;
    waiting = waiting.filter((band) => !go.includes(band));
    for (const band of go) place(band.index);
  };
  items.forEach((item, i) => {
    if (isBand(item)) {
      if (spread() <= level) place(i);
      else waiting.push({ index: i, waited: 0 });
      return;
    }
    place(i);
    for (const band of waiting) band.waited++;
    release();
  });
  release(true);
  return spots;
}
