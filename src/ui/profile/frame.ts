/**
 * Profile frames and effects, the parts without UI (web frames/communityFrame.ts,
 * frames/frameRoom.ts, effects/effectIds.ts and utils/animationLength.ts).
 * Pure: plain numbers in, plain numbers out.
 *
 * A creator's frame is one picture on a fixed template, laid over the card
 * as the web's nine-slice `border-image`: it scales with the card's width,
 * and only the sides between the top and bottom bands stretch with its
 * height. React Native has no border-image, so the same cut is drawn as
 * four pieces of the picture (top band, two sides, bottom band).
 *
 *   0,0 ┌──────────────── 400 ────────────────┐
 *       │       crest room (70 above)          │
 *    70 │   ┌── card 30,70 .. 370,470 ──┐      │
 *   470 │   └────────────────────────────┘      │
 *   510 └───────────────────────────────────────┘
 */

export const FRAME_TEMPLATE = {
  width: 400,
  height: 510,
  /** the file's pixels per template px: the pieces are cut in shares of the picture, so this never reaches the screen */
  density: 2,
  card: { left: 30, top: 70, right: 370, bottom: 470 },
  /** the slices: the frame's band plus what reaches into the card */
  slice: { top: 110, side: 40, bottom: 50 },
} as const;

/** The file's size in pixels (web FRAME_FILE, the backend's PROFILE_FRAME_FILE_SIZE) */
export const FRAME_FILE = {
  width: FRAME_TEMPLATE.width * FRAME_TEMPLATE.density,
  height: FRAME_TEMPLATE.height * FRAME_TEMPLATE.density,
} as const;

const T = FRAME_TEMPLATE;
const CARD_WIDTH = T.card.right - T.card.left;

/** Room round the card a frame uses, in px */
export type FrameRoom = { x: number; top: number; bottom: number };

/** Only a creator's frame (`c:<id>`) is drawn; anything else is no frame */
export const isFrame = (frame: string | undefined) => !!frame && frame.startsWith("c:");

/** The room a frame takes round a card `width` px wide (web frameRoomOf) */
export function frameRoom(frame: string | undefined, width: number): FrameRoom {
  if (!isFrame(frame) || !(width > 0)) return { x: 0, top: 0, bottom: 0 };
  const s = width / CARD_WIDTH;
  return { x: T.card.left * s, top: T.card.top * s, bottom: (T.height - T.card.bottom) * s };
}

/**
 * How wide a framed card is when it stands in from a box `outer` px wide
 * with `gap` px between the frame and each edge (web phone: the frame's
 * room plus 12 px each side).
 */
export function framedCardWidth(outer: number, gap = 12) {
  return Math.max(0, ((outer - 2 * gap) * CARD_WIDTH) / T.width);
}

type Box = { left: number; top: number; width: number; height: number };
/** One piece: the box it fills (from the card's top-left) and where the whole picture sits inside it */
export type FramePiece = { key: string; box: Box; image: Box };

/**
 * The four pieces of a frame round a card of `width` × `height` px: the
 * picture's scale follows the width; the middle 350 template px of the sides
 * stretch to the card's height (web border-image-slice 110 40 50, outset
 * 70 30 40, repeat stretch).
 */
export function framePieces(width: number, height: number): FramePiece[] {
  if (!(width > 0) || !(height > 0)) return [];
  const s = width / CARD_WIDTH;
  const left = -T.card.left * s;
  const top = -T.card.top * s;
  const outerWidth = T.width * s;
  const whole = { left: 0, top: 0, width: outerWidth, height: T.height * s };
  const pieces: FramePiece[] = [
    { key: "top", box: { left, top, width: outerWidth, height: T.slice.top * s }, image: whole },
    {
      key: "bottom",
      box: { left, top: height + (T.height - T.card.bottom - T.slice.bottom) * s, width: outerWidth, height: T.slice.bottom * s },
      image: { ...whole, top: -(T.height - T.slice.bottom) * s },
    },
  ];
  const middle = height - (T.slice.top + T.slice.bottom - T.card.top - (T.height - T.card.bottom)) * s;
  if (middle > 0) {
    const stretch = middle / (T.height - T.slice.top - T.slice.bottom);
    const image = { left: 0, top: -T.slice.top * stretch, width: outerWidth, height: T.height * stretch };
    const y = top + T.slice.top * s;
    pieces.push(
      { key: "start", box: { left, top: y, width: T.slice.side * s, height: middle }, image },
      {
        key: "end",
        box: { left: left + (T.width - T.slice.side) * s, top: y, width: T.slice.side * s, height: middle },
        image: { ...image, left: -(T.width - T.slice.side) * s },
      },
    );
  }
  return pieces;
}

/** How long an effect plays when its file says nothing of its length */
export const EFFECT_DURATION_MS = 4000;
/** Longest any effect plays, whatever its file says */
export const EFFECT_LONGEST_MS = 60_000;

/** One play of an effect's file: its own length within the limits (web effectPlayMs) */
export function effectPlayMs(length: number | undefined) {
  if (!length || !Number.isFinite(length)) return EFFECT_DURATION_MS;
  return Math.min(EFFECT_LONGEST_MS, Math.max(500, length));
}

/**
 * How long one play of an animated picture lasts, from its bytes: the frame
 * times of an animated WebP, GIF or APNG added up (web animationLengthMs).
 * Undefined for a still picture or a file that can't be read.
 */
export function animationLengthMs(bytes: Uint8Array): number | undefined {
  if (isWebp(bytes)) return webpLength(bytes);
  if (isGif(bytes)) return gifLength(bytes);
  if (isPng(bytes)) return apngLength(bytes);
  return undefined;
}

const text = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
const isWebp = (bytes: Uint8Array) => bytes.length >= 12 && text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 4) === "WEBP";
const isGif = (bytes: Uint8Array) => bytes.length >= 13 && text(bytes, 0, 4) === "GIF8";
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const isPng = (bytes: Uint8Array) => bytes.length >= 8 && PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);

function webpLength(bytes: Uint8Array) {
  let at = 12;
  let total = 0;
  let frames = 0;
  while (at + 8 <= bytes.length) {
    const type = text(bytes, at, 4);
    const size = (bytes[at + 4] | (bytes[at + 5] << 8) | (bytes[at + 6] << 16) | (bytes[at + 7] << 24)) >>> 0;
    if (type === "ANMF" && at + 8 + 15 <= bytes.length) {
      const d = at + 8 + 12;
      total += bytes[d] | (bytes[d + 1] << 8) | (bytes[d + 2] << 16);
      frames++;
    }
    at += 8 + size + (size & 1);
  }
  return frames > 1 ? total : undefined;
}

function gifLength(bytes: Uint8Array) {
  let at = 13;
  const packed = bytes[10];
  if (packed & 0x80) at += 3 * 2 ** ((packed & 0x07) + 1);
  let total = 0;
  let frames = 0;
  let delay = 0;
  while (at < bytes.length) {
    const block = bytes[at];
    if (block === 0x3b) break;
    if (block === 0x21) {
      if (bytes[at + 1] === 0xf9 && bytes[at + 2] === 4) delay = bytes[at + 4] | (bytes[at + 5] << 8);
      at += 2;
      while (at < bytes.length && bytes[at] !== 0) at += bytes[at] + 1;
      at += 1;
    } else if (block === 0x2c) {
      const local = bytes[at + 9];
      at += 10;
      if (local & 0x80) at += 3 * 2 ** ((local & 0x07) + 1);
      at += 1;
      while (at < bytes.length && bytes[at] !== 0) at += bytes[at] + 1;
      at += 1;
      total += (delay <= 1 ? 10 : delay) * 10;
      frames++;
      delay = 0;
    } else {
      return undefined;
    }
  }
  return frames > 1 ? total : undefined;
}

function apngLength(bytes: Uint8Array) {
  let at = 8;
  let total = 0;
  let frames = 0;
  let animated = false;
  while (at + 8 <= bytes.length) {
    const size = ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
    const type = text(bytes, at + 4, 4);
    const data = at + 8;
    if (type === "acTL") animated = true;
    if (type === "fcTL" && data + 24 <= bytes.length) {
      const num = (bytes[data + 20] << 8) | bytes[data + 21];
      const den = (bytes[data + 22] << 8) | bytes[data + 23];
      total += (num * 1000) / (den || 100);
      frames++;
    }
    if (type === "IEND") break;
    at = data + size + 4;
  }
  return animated && frames > 1 ? Math.round(total) : undefined;
}
