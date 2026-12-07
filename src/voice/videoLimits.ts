/**
 * The voice server removes a person from the call when they publish video
 * larger than their limit (`features.limits.*.video_resolution`, width ×
 * height compared as a pixel count; voice-ingress `track_published`). A
 * phone's whole screen (1080 × 2400) is about three times the default
 * 1280 × 720, so a shared screen is scaled down before it is published.
 */
type Limits = { video_resolution?: unknown };

/** The live default, used when the server's root document says nothing */
export const FALLBACK_RESOLUTION: readonly [number, number] = [1280, 720];

/** The smallest video pixel count any account may publish (default and new accounts) */
export function videoPixelLimit(features: unknown): number {
  const limits = (features as { limits?: Record<string, Limits | undefined> } | undefined)?.limits;
  let smallest = Infinity;
  for (const kind of ["default", "new_user"]) {
    const size = limits?.[kind]?.video_resolution;
    if (Array.isArray(size) && typeof size[0] === "number" && typeof size[1] === "number" && size[0] > 0 && size[1] > 0) {
      smallest = Math.min(smallest, size[0] * size[1]);
    }
  }
  return Number.isFinite(smallest) ? smallest : FALLBACK_RESOLUTION[0] * FALLBACK_RESOLUTION[1];
}

/**
 * A tournament commentator's screen share (proposal 0007, "Server cost"):
 * the voice join answers `screen_quality` 720 (free: 720p, 30 fps) or 1080
 * (Level 3: 1080p, 60 fps) for a commentator in the commentary room only.
 * The server cannot check a stream's resolution, so the app caps it.
 */
export type ScreenQuality = 720 | 1080;

export const SCREEN_QUALITY: Record<ScreenQuality, { width: number; height: number; fps: number; maxBitrate: number }> = {
  720: { width: 1280, height: 720, fps: 30, maxBitrate: 2_000_000 },
  1080: { width: 1920, height: 1080, fps: 60, maxBitrate: 6_000_000 },
};

/** `screen_quality` of a join answer (anything else: none, the share stays as before) */
export function screenQualityOf(answer: unknown): ScreenQuality | undefined {
  const v = (answer as { screen_quality?: unknown } | undefined)?.screen_quality;
  const n = typeof v === "string" ? Number(v) : v;
  return n === 720 || n === 1080 ? n : undefined;
}

/**
 * The capture and encoding of a capped screen share. The size never goes
 * past the voice server's own pixel limit (`limit`), which removes whoever
 * publishes more; the frame rate and bitrate follow the quality.
 */
export function screenShareSpec(quality: ScreenQuality, limit: number) {
  const q = SCREEN_QUALITY[quality];
  const fit = Math.min(1, Math.sqrt(limit / (q.width * q.height)));
  const width = Math.floor((q.width * fit) / 2) * 2;
  const height = Math.floor((q.height * fit) / 2) * 2;
  return { pixels: width * height, resolution: { width, height, frameRate: q.fps }, encoding: { maxBitrate: q.maxBitrate, maxFramerate: q.fps } };
}

/**
 * The factor (0.1 to 1) that brings a `width` × `height` screen under
 * `limit` pixels. `margin` leaves room for the system bars Android may count
 * in the capture and for its rounding.
 */
export function screenScale(width: number, height: number, limit: number, margin = 0.9): number {
  if (!(width > 0 && height > 0 && limit > 0)) return 0.5;
  const scale = Math.sqrt((limit * margin) / (width * height));
  return Math.max(0.1, Math.min(1, Math.floor(scale * 100) / 100));
}
