import { isDesktop, isWide } from "@/ui/app/useWide";

import { ANCHOR_TTL, notePress, placeMenu, takeAnchor } from "../anchor";

describe("menu anchor", () => {
  it("gives the point of a long press made just now, once", () => {
    notePress(100, 200, 1000);
    expect(takeAnchor(1000 + ANCHOR_TTL - 1)).toEqual({ x: 100, y: 200 });
    expect(takeAnchor(1000 + ANCHOR_TTL)).toBeUndefined();
  });

  it("forgets a press made too long ago", () => {
    notePress(100, 200, 1000);
    expect(takeAnchor(1000 + ANCHOR_TTL + 1)).toBeUndefined();
  });

  const bounds = { width: 1024, height: 768, top: 24, bottom: 20 };
  const size = { width: 320, height: 300 };

  it("opens under and after the finger when it fits", () => {
    expect(placeMenu({ x: 100, y: 100 }, size, bounds)).toEqual({ left: 104, top: 104 });
  });

  it("opens before the finger near the end edge and above it near the bottom", () => {
    expect(placeMenu({ x: 1000, y: 700 }, size, bounds)).toEqual({ left: 676, top: 396 });
  });

  it("stays inside the window when nothing fits", () => {
    expect(placeMenu({ x: 500, y: 400 }, { width: 320, height: 2000 }, bounds)).toEqual({ left: 504, top: 32 });
  });
});

describe("layouts (web Breakpoint.ts)", () => {
  it("is wide from 744 x 500 and desktop above 840 x 600", () => {
    expect(isWide(744, 1133)).toBe(true); // iPad mini portrait
    expect(isWide(694, 1024)).toBe(false); // Split View half
    expect(isWide(768, 1024)).toBe(true);
    expect(isDesktop(834, 1194)).toBe(false); // iPad Air portrait: tablet
    expect(isDesktop(1180, 820)).toBe(true); // landscape
    expect(isDesktop(1024, 600)).toBe(false); // short window: tablet
    expect(isWide(844, 390)).toBe(false); // a phone sideways
  });
});
