import type { IconName, IconShape } from "./icons.generated";

/**
 * Drawings the phone corrects over the web's table (icons.generated.ts is
 * rebuilt from it, so the fixes live here). Owner, 2026-12-03: every icon
 * drawn right and alike.
 * - game-controller: the table's own pad, but with a round thumbstick in the
 *   left grip instead of its + d-pad
 * - no icon sits inside a circle (Maher, 2026-12-15): x-circle, check-circle,
 *   warning-circle, info, question, plus-circle, minus-circle and user-circle
 *   are drawn bare, the mark alone, filling the same box
 */
const PAD =
  "M8.5 5.5h7c2.4 0 4.1 1.4 4.8 3.7l1.3 4.4c.8 2.8-.1 4.9-2.2 4.9-1.2 0-2-.7-2.8-1.8l-.7-.9c-.4-.5-.9-.8-1.6-.8H9.7c-.7 0-1.2.3-1.6.8l-.7.9c-.8 1.1-1.6 1.8-2.8 1.8-2.1 0-3-2.1-2.2-4.9l1.3-4.4c.7-2.3 2.4-3.7 4.8-3.7Z";

const R = { cap: "round", join: "round" } as const;
const dot = (cy: number): IconShape => ({ t: "circle", cx: 12, cy, r: 1.25, fill: "current" });

export const ICON_FIXES: Partial<Record<IconName, readonly IconShape[]>> = {
  "x-circle": [{ t: "path", ...R, d: "M18 6 6 18m12 0L6 6" }],
  "check-circle": [{ t: "path", ...R, d: "m5 13 4.5 4.5L19 7" }],
  "warning-circle": [{ t: "path", ...R, d: "M12 4v10.5" }, dot(19.5)],
  info: [dot(4.75), { t: "path", ...R, d: "M12 9.5V20" }],
  question: [{ t: "path", ...R, d: "M8 8.25a4 4 0 1 1 6.27 3.3c-1.31.88-2.27 1.88-2.27 3.2v.5" }, dot(19.75)],
  "plus-circle": [{ t: "path", ...R, d: "M12 5v14M5 12h14" }],
  "minus-circle": [{ t: "path", ...R, d: "M5 12h14" }],
  "user-circle": [
    { t: "path", ...R, d: "M20 21a7.53 7.53 0 0 0-7.005-6.934L12 14q-.531.015-1 .038c-3.7.181-6.716 3.268-7 6.962" },
    { t: "circle", cx: 12, cy: 7, r: 4, ...R, shape: 1 },
  ],
  "game-controller": [
    { t: "path", join: "round", d: PAD, shape: 1 },
    // a thumbstick, not a + d-pad (no cross shapes, Maher 2026-12-11)
    { t: "circle", cx: 8, cy: 10.5, r: 1.75 },
    // two buttons apart, filled without a line (the 1.5 line added .75 to each radius and they touched)
    { t: "circle", cx: 15.5, cy: 11.75, r: 1, fill: "current", stroke: "none" },
    { t: "circle", cx: 17.75, cy: 9.25, r: 1, fill: "current", stroke: "none" },
  ],
};
