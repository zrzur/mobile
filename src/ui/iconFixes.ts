import type { IconName, IconShape } from "./icons.generated";

/**
 * Drawings the phone corrects over the web's table (icons.generated.ts is
 * rebuilt from it, so the fixes live here). Owner, 2026-12-03: every icon
 * drawn right and alike.
 * - game-controller: the table's pad had a cable running out of its middle,
 *   and a + d-pad; the left grip holds a round thumbstick instead
 * - robot: a plain head with two eyes, like the other line icons (the table's
 *   had ears, a mouth and a ball on its antenna)
 * - chat-circle-dots: the table's bubble held an eye; now the three dots
 * - no icon sits inside a circle (Maher, 2026-12-15): x-circle, check-circle,
 *   warning-circle, info, question, plus-circle, minus-circle and user-circle
 *   are drawn bare, the mark alone, filling the same box
 */
const PAD =
  "M20.153 20.917c1.861-.588 2.407-4.162 1.218-7.983s-3.662-6.44-5.524-5.851c-1.15.363-1.203 1.779-2.15 2.295-.224.122-.537.122-1.165.122h-1.064c-.627 0-.941 0-1.165-.122-.947-.516-1-1.932-2.15-2.295-1.862-.589-4.335 2.031-5.524 5.851s-.643 7.395 1.218 7.983c1.36.43 3.044-.85 4.317-3.059.85-1.473 1.234-1.858 2.94-1.858h1.792c1.706 0 2.09.385 2.94 1.858 1.273 2.209 2.958 3.489 4.317 3.06Z";
const BUBBLE =
  "M21.5 12a9.5 9.5 0 0 1-9.5 9.5c-1.628 0-3.16-.41-4.5-1.131-1.868-1.007-3.125-.071-4.234.097a.53.53 0 0 1-.456-.156.64.64 0 0 1-.117-.703c.436-1.025.835-2.969.29-4.607a9.5 9.5 0 0 1-.483-3 9.5 9.5 0 1 1 19 0";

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
    { t: "path", d: PAD, shape: 1 },
    // a thumbstick, not a + d-pad (no cross shapes, Maher 2026-12-11)
    { t: "circle", cx: 7.75, cy: 12.75, r: 1.6 },
    // two buttons apart, filled without a line (the 1.5 line added .75 to each radius and they touched)
    { t: "circle", cx: 15.5, cy: 11.25, r: 1, fill: "current", stroke: "none" },
    { t: "circle", cx: 18.25, cy: 14, r: 1, fill: "current", stroke: "none" },
  ],
  robot: [
    { t: "path", join: "round", d: "M10.5 7h3c3.3 0 4.95 0 5.975 1.025S20.5 10.7 20.5 14s0 4.95-1.025 5.975S16.8 21 13.5 21h-3c-3.3 0-4.95 0-5.975-1.025S3.5 17.3 3.5 14s0-4.95 1.025-5.975S7.2 7 10.5 7Z", shape: 1 },
    { t: "path", cap: "round", join: "round", d: "M12 7V3.5M9 13v2M15 13v2" },
  ],
  "chat-circle-dots": [
    { t: "path", cap: "round", join: "round", d: BUBBLE, shape: 1 },
    { t: "path", cap: "round", join: "round", d: "M12.126 12H12m-3.876 0H8m8.125 0H16m-3.75 0a.25.25 0 1 1-.5 0 .25.25 0 0 1 .5 0m-4 0a.25.25 0 1 1-.5 0 .25.25 0 0 1 .5 0m8 0a.25.25 0 1 1-.5 0 .25.25 0 0 1 .5 0" },
  ],
};
