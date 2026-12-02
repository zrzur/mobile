import { clampPan, closesViewer, fitted, MAX_SCALE, panLimit, pinchScale, settleScale, zoomOffset } from "../zoomMath";

describe("zoom maths", () => {
  it("fits the picture inside the frame", () => {
    // a wide photo on a tall phone: as wide as the frame, letterboxed above and below
    expect(fitted(4000, 3000, 400, 800)).toEqual({ width: 400, height: 300 });
    // unknown size: the frame
    expect(fitted(0, 0, 400, 800)).toEqual({ width: 400, height: 800 });
  });

  it("lets the zoomed picture move only as far as it overhangs the frame (not into the letterbox)", () => {
    // 300 tall picture in an 800 tall frame at 2×: 600 < 800, no vertical room at all
    expect(panLimit(300, 800, 2)).toBe(0);
    // at 4×: 1200 tall, 200 over each side
    expect(panLimit(300, 800, 4)).toBe(200);
    expect(clampPan(350, 200)).toBe(200);
    expect(clampPan(-350, 200)).toBe(-200);
  });

  it("gives way a little past the ends of a pinch and settles inside them", () => {
    expect(pinchScale(3)).toBe(3);
    expect(pinchScale(MAX_SCALE + 4)).toBe(MAX_SCALE + 1);
    expect(pinchScale(0.6)).toBeCloseTo(0.9);
    expect(settleScale(6)).toBe(MAX_SCALE);
    expect(settleScale(0.9)).toBe(1);
  });

  it("zooms where the finger tapped", () => {
    // tapped 100 px right of centre: at 2.5× the picture moves 150 px left so that point stays put
    expect(zoomOffset(100, 2.5, 1000)).toBe(-150);
    // but never past the edge
    expect(zoomOffset(100, 2.5, 80)).toBe(-80);
  });

  it("closes on a long enough or quick enough swipe down", () => {
    expect(closesViewer(130, 0)).toBe(true);
    expect(closesViewer(40, 1200)).toBe(true);
    expect(closesViewer(40, 300)).toBe(false);
    expect(closesViewer(10, 3000)).toBe(false);
  });
});
