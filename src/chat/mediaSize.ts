/**
 * The size of a picture or video in a message (web utils/mediaSize.ts
 * fitMessageMedia): the whole picture inside 420 × 420 (and the width the
 * phone has), small ones scaled up to at least 160 × 120, an unknown size
 * drawn 160 × 120.
 */
export function fitMessageMedia(width: number | undefined, height: number | undefined, maxWidth = 420): { width: number; height: number } {
  const room = Math.min(420, maxWidth);
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: Math.min(160, room), height: 120 };
  }
  const grow = Math.max(1, 160 / width, 120 / height);
  const scale = Math.min(grow, room / width, 420 / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
