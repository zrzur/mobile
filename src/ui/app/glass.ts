import type { RowInk } from "./parts";

/**
 * Rows on a coloured profile in the status bubble's dark glass (owner,
 * 2026-12-01: "like the box above"): the bubble's fill and rim from the
 * palette, white words, so they sit on any colour a person picks.
 */
export function glassInk(glass: { glassFill: string; glassEdge: string; onOverlay: string }): RowInk {
  return {
    fill: glass.glassFill,
    edge: glass.glassEdge,
    line: "rgba(255,255,255,0.10)",
    pressed: "rgba(0,0,0,0.2)",
    text: glass.onOverlay,
    muted: "rgba(255,255,255,0.72)",
    icon: "rgba(255,255,255,0.85)",
  };
}
