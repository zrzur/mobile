import { memo, useMemo } from "react";
import Svg, { Rect } from "react-native-svg";

import { BADGE_NATURAL_COLOURS, PIXEL_BADGES } from "./serverTagPixels";
import { isTagColour, serverTagBadgeOf } from "./serverTags";

/** The outline around every badge */
const OUTLINE = "#140f1c";

/** `#rrggbb` moved towards another colour by `amount` (0–1) */
export function mixHex(from: string, to: string, amount: number) {
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((at) =>
        Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** The runs of a badge in the given colour (web ServerTagBadge) */
export function badgeRects(name: string | null | undefined, colour: string | null | undefined) {
  const badge = serverTagBadgeOf(name);
  const main = isTagColour(colour) ? colour.toLowerCase() : (BADGE_NATURAL_COLOURS[badge] ?? "#8a8f98");
  const paint: Record<string, string> = { m0: mixHex(main, "#ffffff", 0.42), m1: main, m2: mixHex(main, "#000000", 0.38), o: OUTLINE };
  return (PIXEL_BADGES[badge] ?? "").split(";").filter(Boolean).map((run) => {
    const [y, x, width, key] = run.split(",");
    return { y: Number(y), x: Number(x), width: Number(width), fill: paint[key] ?? key };
  });
}

/**
 * A server tag's badge: a 16 × 16 pixel drawing (web ServerTagBadge). Its
 * body takes the tag's colour; eyes, gold and the outline keep their own.
 */
export const ServerTagBadge = memo(function ServerTagBadge({ name, colour, size = 16 }: { name?: string | null; colour?: string | null; size?: number }) {
  const rects = useMemo(() => badgeRects(name, colour), [name, colour]);
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {rects.map((r, i) => (
        <Rect key={i} x={r.x} y={r.y} width={r.width} height={1} fill={r.fill} />
      ))}
    </Svg>
  );
});
