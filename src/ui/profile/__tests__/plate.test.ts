import { MEMBER_ROW, PLATE_FADE, PLATE_RATIO, drawnBox, fadeStart, fitRow, fitWhole, memberRowBox, plateCoverStops, plateFrame, plateInk, plateSource } from "../plate";

describe("plateFrame (web nameplateLayer)", () => {
  it("takes the row's height less 3 px above and below, at the art's shape", () => {
    const f = plateFrame();
    expect(MEMBER_ROW).toBe(44);
    expect(f.top).toBe(3);
    expect(f.height).toBe(38);
    expect(f.width).toBeCloseTo(38 * (448 / 84), 5);
    expect(f.end).toBe(8);
    expect(f.radius).toBe(10);
  });

  it("never grows wider than the row less 8 px on each side", () => {
    expect(plateFrame(44, 150).width).toBe(134);
    expect(plateFrame(44, 351).width).toBeCloseTo(38 * PLATE_RATIO, 5);
    expect(plateFrame(44, 10).width).toBe(0);
  });
});

describe("plateCoverStops (web --z-plate-fade as a cover)", () => {
  it("hides what the mask hides: 98 % at the start, nothing from the middle", () => {
    const stops = plateCoverStops(false);
    expect(stops).toHaveLength(PLATE_FADE.length);
    expect(stops[0]).toEqual({ offset: 0, opacity: 0.98 });
    expect(stops.at(-1)).toEqual({ offset: 0.5, opacity: 0 });
    // the plate comes in on an ease-in curve: the cover only ever thins
    for (let i = 1; i < stops.length; i++) expect(stops[i].opacity).toBeLessThanOrEqual(stops[i - 1].opacity);
  });

  it("starts on the right in right-to-left, in ascending offsets", () => {
    const stops = plateCoverStops(true);
    expect(stops[0]).toEqual({ offset: 0.5, opacity: 0 });
    expect(stops.at(-1)).toEqual({ offset: 1, opacity: 0.98 });
    for (let i = 1; i < stops.length; i++) expect(stops[i].offset).toBeGreaterThan(stops[i - 1].offset);
    // the mirror of the left-to-right cover
    const ltr = plateCoverStops(false);
    for (const stop of stops) expect(ltr.find((s) => Math.abs(s.offset - (1 - stop.offset)) < 1e-9)?.opacity).toBe(stop.opacity);
  });
});

describe("plateSource", () => {
  it("is nothing without a plate, or with one this app does not know", () => {
    expect(plateSource(undefined, "https://cdn")).toBeUndefined();
    expect(plateSource({}, "https://cdn")).toBeUndefined();
    expect(plateSource({ nameplate: "no-such-plate" }, "https://cdn")).toBeUndefined();
  });

  it("uses one file for a built-in plate in both directions (the plate is mirrored where drawn)", () => {
    expect(plateSource({ nameplate: "flag-eg" }, undefined)).toBe("https://app.zrzur.com/nameplates/flag-eg.svg");
  });

  it("shows a creator's plate as its still picture, the same in both directions", () => {
    const style = { nameplate: "c:abc", nameplate_file: "file_1" };
    expect(plateSource(style, "https://cdn.example")).toBe("https://cdn.example/decorations/file_1");
    expect(plateSource(style, undefined)).toBeUndefined();
  });
});

describe("plateInk (web --z-plate-ink)", () => {
  it("is white with a dark halo on dark themes", () => {
    expect(plateInk(true, "#111111")).toEqual({ color: "#FFFFFF", halo: "rgba(0,0,0,0.7)", radius: 4 });
  });
  it("is the theme's ink with a light halo on light themes", () => {
    const ink = plateInk(false, "#171925");
    expect(ink.color).toBe("#171925");
    expect(ink.halo).toMatch(/^rgba\(255,255,255/);
  });
});

describe("memberRowBox (web MenuButton on a phone)", () => {
  it("paints a 36 px box in a 44 px row", () => {
    for (const boxed of [true, false]) expect(MEMBER_ROW - memberRowBox(boxed).inset * 2).toBe(36);
  });
  it("lines up with the invite row inside the channel details' box", () => {
    expect(memberRowBox(true)).toMatchObject({ margin: 6, padStart: 8, padEnd: 8, gap: 12, radius: 12 });
  });
  it("keeps the sidebar's spacing on the member page", () => {
    expect(memberRowBox(false)).toMatchObject({ margin: 8, padStart: 14, padEnd: 8, gap: 8, radius: 10 });
  });
});

describe("fitRow (web userStyle fitRow)", () => {
  // Wicktooth Jack: a 512 x 96 still whose drawing is x 186..507, y 8..87
  const jack = { width: 512, height: 96, box: { minX: 186, minY: 8, maxX: 507, maxY: 87 } };

  it("scales the drawing, not its empty margin, to the row's height", () => {
    const f = fitRow(jack, 44);
    const scale = 44 / 80;
    expect(f.height).toBeCloseTo(96 * scale, 1);
    expect(f.width).toBeCloseTo(512 * scale, 1);
    // the drawing's top on the row's top, its bottom on the row's bottom
    expect(f.top).toBeCloseTo(-8 * scale, 1);
    expect(f.top + 88 * scale).toBeCloseTo(44, 0);
  });

  it("keeps the art's own shape and holds the drawing's end to the row's end", () => {
    const f = fitRow(jack, 44);
    expect(f.width / f.height).toBeCloseTo(512 / 96, 2);
    expect(f.end).toBeCloseTo(-(512 - 1 - 507) * (44 / 80), 1);
  });

  it("an image drawn to its edges fills the row's height exactly", () => {
    const f = fitRow({ width: 512, height: 96, box: { minX: 0, minY: 0, maxX: 511, maxY: 95 } }, 44);
    expect(f).toEqual({ width: 234.67, height: 44, end: 0, top: 0, start: 0 });
  });

  it("shows an unmeasured image whole, in its own shape", () => {
    expect(fitWhole(1024, 192, 44)).toEqual({ width: 234.67, height: 44, end: 0, top: 0, start: 0 });
    expect(fitWhole(0, 0, 44).width).toBeCloseTo(44 * PLATE_RATIO, 1);
  });
});

describe("drawnBox (web drawnBox)", () => {
  it("finds the visible pixels, ignoring a faint trace", () => {
    const alpha = (x: number, y: number) => (x >= 3 && x <= 6 && y >= 1 && y <= 2 ? 255 : x === 0 ? 10 : 0);
    expect(drawnBox(alpha, 10, 4)).toEqual({ minX: 3, minY: 1, maxX: 6, maxY: 2 });
    expect(drawnBox(() => 0, 10, 4)).toBeUndefined();
  });
});

describe("fadeStart", () => {
  it("starts the fade where the drawing starts on a row wider than it", () => {
    // a 300 px image held to the end of a 375 px plate, drawn from 30 px in
    expect(fadeStart({ width: 300, end: 0, start: 30 }, 375)).toBe(105);
  });
  it("never before the plate's start when the drawing is wider than the row", () => {
    expect(fadeStart({ width: 300, end: -2, start: 10 }, 220)).toBe(0);
  });
});
