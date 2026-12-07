import { FALLBACK_RESOLUTION, screenMaxBitrateOf, screenQualityOf, screenScale, screenShareSpec, videoPixelLimit } from "../videoLimits";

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

describe("a commentator's screen quality (server cost)", () => {
  it("reads screen_quality from the join answer, else nothing", () => {
    expect(screenQualityOf({ token: "t", url: "u", screen_quality: 720 })).toBe(720);
    expect(screenQualityOf({ screen_quality: "1080" })).toBe(1080);
    expect(screenQualityOf({ screen_quality: 480 })).toBeUndefined();
    expect(screenQualityOf({ token: "t" })).toBeUndefined();
    expect(screenQualityOf(undefined)).toBeUndefined();
  });

  it("caps the bitrate at the join's screen_max_bitrate", () => {
    expect(screenMaxBitrateOf({ screen_quality: 720, screen_max_bitrate: 1_500_000 })).toBe(1_500_000);
    expect(screenMaxBitrateOf({ screen_max_bitrate: 0 })).toBeUndefined();
    expect(screenMaxBitrateOf({})).toBeUndefined();
    expect(screenShareSpec(720, 1_500_000).encoding).toEqual({ maxBitrate: 1_500_000, maxFramerate: 30 });
    expect(screenShareSpec(1080, 3_000_000).encoding).toEqual({ maxBitrate: 3_000_000, maxFramerate: 60 });
    // never above the quality's own
    expect(screenShareSpec(720, 9_000_000).encoding.maxBitrate).toBe(1_500_000);
  });

  it("caps 720 at 720p/30 and 1080 at 1080p/60", () => {
    expect(screenShareSpec(720)).toEqual({ pixels: 1280 * 720, resolution: { width: 1280, height: 720, frameRate: 30 }, encoding: { maxBitrate: 1_500_000, maxFramerate: 30 } });
    expect(screenShareSpec(1080)).toEqual({ pixels: 1920 * 1080, resolution: { width: 1920, height: 1080, frameRate: 60 }, encoding: { maxBitrate: 3_000_000, maxFramerate: 60 } });
  });
});
