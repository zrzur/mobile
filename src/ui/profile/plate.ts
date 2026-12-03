/**
 * A nameplate behind a member row, as the web draws it (MemberSidebar
 * `nameplateLayer` and decorations.css `.z-plate`). Pure maths, so the row
 * and its tests agree.
 */
import { nameplateUrl, type UserStyle } from "@/ui/designs/style";

/**
 * Height of a member row. The web's is 44 (--z-member-row-height) in a
 * 240 px sidebar; a phone's row is half again as wide, so it is 56 here and
 * a nameplate, drawn at the row's height, runs about the row's whole width
 * as it does on a computer, big enough to be seen (owner, 2026-12-03).
 */
export const MEMBER_ROW = 56;

/** Height of a member list's group title row (web: 44) */
export const MEMBER_TITLE_ROW = 44;

/** Size of a member row's picture (web: 32 in its 44 px row) */
export const MEMBER_AVATAR = 40;

/** Shape of every nameplate (web NAMEPLATE_RATIO "448 / 84") */
export const PLATE_RATIO = 448 / 84;

/**
 * Where the plate sits in its row: the row's height less 3 px above and
 * below (two plated rows never touch), 8 px from the row's end, at the art's
 * own shape, and never wider than the row less 8 px on each side.
 */
export function plateFrame(row: number = MEMBER_TITLE_ROW, rowWidth?: number) {
  const height = row - 6;
  const natural = height * PLATE_RATIO;
  const width = rowWidth === undefined ? natural : Math.max(0, Math.min(natural, rowWidth - 16));
  return { top: 3, end: 8, height, width, radius: 10 };
}

/** A nameplate image measured: its size and the box of its drawn pixels (web PlateDrawn) */
export type PlateDrawn = {
  width: number;
  height: number;
  box: { minX: number; minY: number; maxX: number; maxY: number };
};

/**
 * A nameplate in a member row, as the web shows one (userStyle fitRow): the
 * drawing, its empty margin left out, scaled to the row's height in its own
 * proportions and held to the row's end; whatever is left over at the start
 * runs under the avatar, where the fade hides it. In pixels: the image's
 * size, how far its end and top edges sit past the plate's, and where in
 * the image the drawing starts (`start`, from the image's own start).
 */
export function fitRow(drawn: PlateDrawn, row: number = MEMBER_ROW) {
  const { width, height, box } = drawn;
  const drawnH = Math.max(1, box.maxY - box.minY + 1);
  const scale = row / drawnH;
  // `|| 0`: no -0 where the drawing already reaches the edge
  const px = (n: number) => Math.round(n * 100) / 100 || 0;
  return { width: px(width * scale), height: px(height * scale), end: px(-(width - 1 - box.maxX) * scale), top: px(-box.minY * scale), start: px(box.minX * scale) };
}

/** The image whole at the row's height, in its own shape, held to the end: until it is measured, or when it can't be */
export function fitWhole(width: number, height: number, row: number = MEMBER_ROW) {
  const ratio = width > 0 && height > 0 ? width / height : PLATE_RATIO;
  return { width: Math.round(row * ratio * 100) / 100, height: row, end: 0, top: 0, start: 0 };
}

/** The box of an image's visible pixels, alpha above a faint trace (web drawnBox) */
/**
 * Where the fade starts, from the plate's start: at the drawing's own start.
 * On a computer the drawing is wider than the sidebar's row and runs under
 * the avatar, so the web's fade over the row hides its start; a phone's row
 * is wider than the drawing, so the fade starts where the drawing does and
 * no edge of it is ever seen. Never before the plate's start.
 */
export function fadeStart(fit: { width: number; end: number; start: number }, plateWidth: number) {
  const imageStart = plateWidth - fit.end - fit.width;
  return Math.max(0, Math.round((imageStart + fit.start) * 100) / 100);
}

export function drawnBox(alpha: (x: number, y: number) => number, width: number, height: number) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha(x, y) > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? undefined : { minX, minY, maxX, maxY };
}

/**
 * The web's mask (`--z-plate-fade`): how much of the plate shows from its
 * start (0) to its middle (0.5); whole from there to the emblem end. A faint
 * trace under the avatar and the name, coming in on an ease-in curve.
 */
export const PLATE_FADE: readonly (readonly [number, number])[] = [
  [0, 0.02],
  [0.0625, 0.02],
  [0.125, 0.04],
  [0.1875, 0.08],
  [0.25, 0.15],
  [0.3125, 0.27],
  [0.375, 0.45],
  [0.4375, 0.7],
  [0.5, 1],
];

/**
 * A phone has no CSS mask over an SVG picture, so the same fade is drawn as a
 * cover in the colour under the row, laid over the plate: where the mask
 * shows 2 % of the plate the cover hides 98 %. Stops run left to right in
 * screen space; in right-to-left the plate's start (its faint side) is on the
 * right, as the web turns the mask's angle to 270deg.
 */
export function plateCoverStops(rtl: boolean): { offset: number; opacity: number }[] {
  const ltr = PLATE_FADE.map(([offset, shown]) => ({ offset, opacity: round(1 - shown) }));
  if (!rtl) return ltr;
  return ltr.map((stop) => ({ offset: round(1 - stop.offset), opacity: stop.opacity })).reverse();
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/**
 * The plate's picture, the same file in both directions: in right-to-left
 * the whole plate is mirrored where it is drawn, art and fade together,
 * never the words (web decorations.css `.z-plate:dir(rtl)::before`).
 */
export function plateSource(style: UserStyle | undefined, cdn: string | undefined): string | undefined {
  if (!style?.nameplate) return undefined;
  return nameplateUrl(style, cdn);
}

/**
 * The words on a plate (web --z-plate-ink and --z-plate-ink-halo): white
 * with a dark halo on dark themes, the theme's ink with a light halo on
 * light ones, so a name reads where the plate is faint and where it is not.
 */
export function plateInk(dark: boolean, lightInk: string) {
  return dark
    ? { color: "#FFFFFF", halo: "rgba(0,0,0,0.7)", radius: 4 }
    : { color: lightInk, halo: "rgba(255,255,255,0.95)", radius: 6 };
}

/**
 * A member row's box (web MenuButton on a phone): a 56 px row whose painted
 * box is 48 px high (4 px above and under take the touch). In the channel
 * details' filled box (web ChannelDetailsPhone `Members`) the row lines up
 * with the invite row: 6 px in, 8 px padding, 12 px between picture and
 * name, radius 12. Elsewhere (the member page, web sidebar): 8 px in, 14 px
 * at the start, 8 at the end, 8 px gap, radius 10.
 */
export function memberRowBox(boxed: boolean) {
  return boxed
    ? { margin: 6, padStart: 8, padEnd: 8, gap: 12, radius: 12, inset: 4 }
    : { margin: 8, padStart: 14, padEnd: 8, gap: 8, radius: 10, inset: 4 };
}
