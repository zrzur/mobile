/**
 * CSS `grid-template-columns: repeat(auto-fill, minmax(<min>px, 1fr))` with
 * a `gap`, worked out for a row of `width`: how many columns fit and how
 * wide each one is (web Home ServerGrid 104, Waiting 240, Strip 112).
 */
export function autoFill(width: number, min: number, gap: number): { columns: number; size: number } {
  if (!(width > 0)) return { columns: 1, size: 0 };
  const columns = Math.max(1, Math.floor((width + gap) / (min + gap)));
  return { columns, size: Math.floor(((width - gap * (columns - 1)) / columns) * 100) / 100 };
}
