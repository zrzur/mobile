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
 * The factor (0.1 to 1) that brings a `width` × `height` screen under
 * `limit` pixels. `margin` leaves room for the system bars Android may count
 * in the capture and for its rounding.
 */
export function screenScale(width: number, height: number, limit: number, margin = 0.9): number {
  if (!(width > 0 && height > 0 && limit > 0)) return 0.5;
  const scale = Math.sqrt((limit * margin) / (width * height));
  return Math.max(0.1, Math.min(1, Math.floor(scale * 100) / 100));
}
