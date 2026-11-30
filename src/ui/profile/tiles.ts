/** Profile tiles, the parts without UI (web ProfileTiles.tsx, WornPreviews.tsx) */
import type { UserStyle } from "@/ui/designs/style";

/** Tiles in a row, and before Show more (owner, 2026-11-29: "only 3, all this size") */
export const TILES_PER_ROW = 3;

/** Whether some tiles wait behind Show more */
export const tilesLeftOut = (count: number, perRow = TILES_PER_ROW) => count > perRow;

/**
 * The tiles to draw: before Show more the first row, squares only (a plate
 * in its square); after it the wide ones first, each a row, then the
 * squares three a row (web ProfileTiles)
 */
export function tileLayout<T extends { wide?: unknown }>(tiles: T[], all: boolean, perRow = TILES_PER_ROW): { wide: T[]; square: T[] } {
  if (!all) return { wide: [], square: tiles.slice(0, perRow) };
  return { wide: tiles.filter((tile) => tile.wide), square: tiles.filter((tile) => !tile.wide) };
}

/** Whether a style has a name style worth a tile of its own */
export const wearsNameStyle = (style: UserStyle | undefined) => !!style && ((!!style.name_font && style.name_font !== "default") || !!style.name_effect || !!style.name_colour?.length);

