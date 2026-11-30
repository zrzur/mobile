import { actionsRoom, leadIconOnly } from "../logic";
import { FRAME_FILE, FRAME_TEMPLATE, framedCardWidth, frameRoom, framePieces, type FramePiece } from "../frame";

/**
 * The part of the picture a piece shows, in template px (0..400 × 0..510):
 * what CSS border-image-slice cuts for that place. The picture is drawn at
 * `image` inside the piece's `box`, both in screen points.
 */
function shown(piece: FramePiece) {
  const sx = piece.image.width / FRAME_TEMPLATE.width;
  const sy = piece.image.height / FRAME_TEMPLATE.height;
  const round = (n: number) => Math.round(n * 1000) / 1000 + 0;
  return {
    left: round(-piece.image.left / sx),
    top: round(-piece.image.top / sy),
    right: round((piece.box.width - piece.image.left) / sx),
    bottom: round((piece.box.height - piece.image.top) / sy),
  };
}

/** Where a piece lies round the card, as the border-image area cut by its widths */
const at = (piece: FramePiece) => ({ left: piece.box.left, top: piece.box.top, right: piece.box.left + piece.box.width, bottom: piece.box.top + piece.box.height });

describe("framePieces: the web's nine-slice border-image", () => {
  // a phone 375 points wide: the framed card stands in by its frame and 12 px (web UserProfile data-framed)
  const card = framedCardWidth(375);
  const height = 640;
  const s = card / 340;
  const by = Object.fromEntries(framePieces(card, height).map((p) => [p.key, p]));

  it("knows the file is twice the template and cuts by shares, never by file pixels", () => {
    expect(FRAME_FILE).toEqual({ width: 800, height: 1020 });
    // a 800 × 1020 file is laid at the template's size times the card's scale, in points
    expect(by.top.image.width).toBeCloseTo(400 * s);
    expect(by.top.image.height).toBeCloseTo(510 * s);
    expect(by.top.image.width).toBeLessThan(card + 2 * frameRoom("c:x", card).x + 0.01);
  });

  it("stands a phone's framed card 12 px clear of the screen's edges", () => {
    expect(card).toBeCloseTo(298.35, 2);
    expect(card + 2 * frameRoom("c:x", card).x + 24).toBeCloseTo(375);
  });

  it("shows each band of the picture in its place (slice 110 40 50, outset 70 30 40)", () => {
    expect(shown(by.top)).toEqual({ left: 0, top: 0, right: 400, bottom: 110 });
    expect(shown(by.bottom)).toEqual({ left: 0, top: 460, right: 400, bottom: 510 });
    expect(shown(by.start)).toEqual({ left: 0, top: 110, right: 40, bottom: 460 });
    expect(shown(by.end)).toEqual({ left: 360, top: 110, right: 400, bottom: 460 });
  });

  it("lays the bands round the card's edges, reaching into it only by the band", () => {
    const close = (a: Record<string, number>, b: Record<string, number>) => Object.keys(b).forEach((k) => expect(a[k]).toBeCloseTo(b[k], 6));
    close(at(by.top), { left: -30 * s, top: -70 * s, right: card + 30 * s, bottom: 40 * s });
    close(at(by.bottom), { left: -30 * s, top: height - 10 * s, right: card + 30 * s, bottom: height + 40 * s });
    close(at(by.start), { left: -30 * s, top: 40 * s, right: 10 * s, bottom: height - 10 * s });
    close(at(by.end), { left: card - 10 * s, top: 40 * s, right: card + 30 * s, bottom: height - 10 * s });
    // nothing is drawn over the card's middle (border-image without `fill`)
    for (const piece of Object.values(by)) {
      const box = at(piece);
      const overMiddle = box.left < card - 10 * s && box.right > 10 * s && box.top < height - 10 * s && box.bottom > 40 * s;
      expect(overMiddle).toBe(false);
    }
  });

  it("scales with the card's width only; the sides stretch with its height", () => {
    const short = Object.fromEntries(framePieces(card, 300).map((p) => [p.key, p]));
    expect(short.top.box).toEqual(by.top.box);
    expect(short.start.box.width).toBeCloseTo(40 * s);
    expect(short.start.box.height).toBeCloseTo(300 - 50 * s);
    expect(shown(short.start)).toEqual({ left: 0, top: 110, right: 40, bottom: 460 });
    // a card too short for its sides draws only the bands
    expect(framePieces(card, 40).map((p) => p.key)).toEqual(["top", "bottom"]);
  });
});

describe("profile actions: the first button never shortens", () => {
  it("has the room beside the avatar", () => {
    expect(actionsRoom(375)).toBe(375 - 132);
    expect(actionsRoom(298.35)).toBeCloseTo(166.35);
  });
  it("keeps its words while they fit, its icon alone when they don't", () => {
    // Message 120 wide, add friend and More: 120 + 2 × 52 = 224
    expect(leadIconOnly(120, 2, actionsRoom(375))).toBe(false);
    expect(leadIconOnly(120, 2, actionsRoom(298.35))).toBe(true);
    // not measured yet: words
    expect(leadIconOnly(0, 2, 100)).toBe(false);
  });
});
