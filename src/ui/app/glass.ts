import { luminance } from "@/theme/presets";

import type { RowInk } from "./parts";

/** Glass rows for a coloured profile: translucent white over `under`, text in the profile's ink */
export function glassInk(under: string, text: string, muted: string): RowInk {
  const light = luminance(under) > 0.4;
  return {
    fill: light ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.09)",
    edge: light ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.16)",
    line: light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.10)",
    pressed: light ? "rgba(255,255,255,0.6)" : "rgba(255,255,255,0.16)",
    text,
    muted,
    icon: muted,
  };
}
