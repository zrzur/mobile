import { appearPlan, poseFrame } from "../appear";
import { flingDuration, MOTION_MS, ruleDuration } from "../motion";
import { defaultAreas, SHOWN } from "../motionPresets";
import { backEdgeSlop, BACK_EDGE, crossed, flingOrHalf, resist, SWIPE_FLING, swipeOffset, trayShift } from "../swipeMath";

describe("drag rules", () => {
  it("resists past the limit on either side, and stops at the max", () => {
    expect(resist(40, 64)).toBe(40);
    expect(resist(64, 64)).toBe(64);
    expect(resist(84, 64)).toBeCloseTo(64 + 20 * 0.35);
    expect(resist(-84, 64)).toBeCloseTo(-(64 + 20 * 0.35));
    expect(resist(1000, 64, 0.35, 88)).toBe(88);
    expect(resist(-1000, 64, 0.35, 88)).toBe(-88);
  });

  it("keeps the swipe row's numbers as they were", () => {
    expect(swipeOffset(176, 152, 0, 390, false, false)).toBeCloseTo(152 + 24 * 0.2);
    expect(swipeOffset(-176, 0, 152, 390, false, false)).toBeCloseTo(-(152 + 24 * 0.2));
  });

  it("lets a fling decide, else half way", () => {
    expect(flingOrHalf(10, SWIPE_FLING + 1, 100)).toBe(true);
    expect(flingOrHalf(90, -SWIPE_FLING - 1, 100)).toBe(false);
    expect(flingOrHalf(51, 0, 100)).toBe(true);
    expect(flingOrHalf(49, 0, 100)).toBe(false);
  });

  it("buzzes once, on the frame it crosses", () => {
    expect(crossed(false, true)).toBe(true);
    expect(crossed(true, true)).toBe(false);
    expect(crossed(true, false)).toBe(false);
  });

  it("leaves the back-swipe edge to the system on the reading side", () => {
    expect(backEdgeSlop(false)).toEqual({ left: -BACK_EDGE });
    expect(backEdgeSlop(true)).toEqual({ right: -BACK_EDGE });
  });
});

describe("durations", () => {
  it("keeps small things within 150–250 ms and screens within 350 ms", () => {
    expect(ruleDuration(100)).toBe(150);
    expect(ruleDuration(380)).toBe(MOTION_MS.smallMax);
    expect(ruleDuration(200)).toBe(200);
    expect(ruleDuration(800, "screen")).toBe(MOTION_MS.screenMax);
  });
});

describe("appear", () => {
  it("fades in rising and fades out sinking, a little quicker", () => {
    const { enter, exit } = appearPlan(false, undefined);
    expect(enter).toMatchObject({ from: { opacity: 0, translateY: 6 }, to: SHOWN, duration: MOTION_MS.enter });
    expect(exit).toMatchObject({ from: SHOWN, to: { opacity: 0, translateY: 3 }, duration: MOTION_MS.exit });
    expect(exit!.duration).toBeLessThan(enter!.duration);
  });

  it("only fades with reduced motion, even when the editor has settings", () => {
    const { enter, exit } = appearPlan(true, defaultAreas().popouts);
    expect(enter!.from).toEqual({ ...SHOWN, opacity: 0 });
    expect(exit!.to).toEqual({ ...SHOWN, opacity: 0 });
    expect(enter!.easing).toBe("linear");
  });

  it("follows the animation editor for a part, mirrored in Arabic", () => {
    const areas = defaultAreas();
    areas.popouts.enter = { style: "slide", duration: 200, easing: "smooth", direction: "start" };
    const ltr = appearPlan(false, areas.popouts, {}, false);
    const rtl = appearPlan(false, areas.popouts, {}, true);
    expect(ltr.enter!.duration).toBe(200);
    expect(ltr.enter!.from.translateX).toBe(-rtl.enter!.from.translateX);
  });

  it("shows and hides at once when the editor says none", () => {
    const areas = defaultAreas();
    areas.popouts.enter = { ...areas.popouts.enter, style: "none" };
    expect(appearPlan(false, areas.popouts).enter).toBeNull();
  });

  it("lists every transform in each frame", () => {
    expect(poseFrame(SHOWN).transform).toHaveLength(4);
  });
});

describe("swipe row trays", () => {
  it("waits just past its edge at rest and slides in by the offset", () => {
    // English: the start tray is left of the row, the end tray right of it
    expect(trayShift(0, 390, "start", false)).toBe(-390);
    expect(trayShift(152, 390, "start", false)).toBe(-238);
    expect(trayShift(0, 390, "end", false)).toBe(390);
    expect(trayShift(-152, 390, "end", false)).toBe(238);
    // a tray never shows for the other side's pull, and never past the row
    expect(trayShift(-50, 390, "start", false)).toBe(-390);
    expect(trayShift(900, 390, "start", false)).toBeCloseTo(0);
  });

  it("mirrors in Arabic", () => {
    expect(trayShift(152, 390, "start", true)).toBe(238);
    expect(trayShift(-152, 390, "end", true)).toBe(-238);
  });
});

describe("fling duration", () => {
  it("leaves as fast as it was thrown, within 120–250 ms", () => {
    expect(flingDuration(500, 0)).toBe(250);
    expect(flingDuration(500, 4000)).toBe(125);
    expect(flingDuration(500, 20000)).toBe(120);
    expect(flingDuration(500, 1000)).toBe(250);
    expect(flingDuration(-300, -3000)).toBe(120);
  });
});
