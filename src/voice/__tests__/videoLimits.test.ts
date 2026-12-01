import { FALLBACK_RESOLUTION, screenScale, videoPixelLimit } from "../videoLimits";

describe("video limits", () => {
  it("takes the smallest of the default and new-account limits", () => {
    expect(videoPixelLimit({ limits: { default: { video_resolution: [1920, 1080] }, new_user: { video_resolution: [1280, 720] } } })).toBe(1280 * 720);
  });

  it("falls back to 1280 × 720 when the server says nothing", () => {
    expect(videoPixelLimit(undefined)).toBe(FALLBACK_RESOLUTION[0] * FALLBACK_RESOLUTION[1]);
    expect(videoPixelLimit({ limits: { default: { video_resolution: [0, 0] } } })).toBe(1280 * 720);
  });

  it("scales a phone screen under the limit", () => {
    const limit = 1280 * 720;
    for (const [w, h] of [
      [1080, 2400],
      [1440, 3200],
      [720, 1600],
      [2208, 1768],
    ]) {
      const scale = screenScale(w, h, limit);
      expect(Math.floor(w * scale) * Math.floor(h * scale)).toBeLessThanOrEqual(limit);
      expect(scale).toBeGreaterThan(0.1);
    }
  });

  it("keeps a screen that already fits", () => {
    expect(screenScale(640, 480, 1280 * 720)).toBe(1);
  });
});
