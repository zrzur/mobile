/**
 * The feather, Zrzur's own mark for Designs (web icons/FeatherIcon.tsx,
 * tone "plain"): one colour, three notches cut into the vane, the shaft.
 * Drawn here because the icon set has no feather.
 */
import Svg, { Path } from "react-native-svg";

import { BadgeMark } from "@/ui/profile/parts";

import { iconSize } from "@/theme/tokens";

/** the notches cut into the vane: a shade of black over the colour (web --z-feather-cut) */
const CUT = "rgba(0,0,0,0.35)";

export function Feather({ color, size = iconSize.lg }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: "visible" }} aria-hidden>
      <Path
        d="M20.6 2.6c-5.9-.4-11.6 3.3-13.5 9.6l-1.5 5 2.3-.7c.4-1.3 1.1-2.6 2-3.6l-1 3.2c6.2-.3 10.9-4.9 11.9-11 .2-1.4-.1-2.3-.2-2.5Z"
        fill={color}
      />
      <Path
        d="M17.3 6.6 19.6 5.6M14.6 9.6 18 8.3M12.2 12.9l3.6-.9"
        fill="none"
        stroke={CUT}
        strokeWidth={1}
        strokeLinecap="round"
      />
      <Path d="M3.4 20.6 15.8 8.2" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" opacity={0.95} />
    </Svg>
  );
}

/**
 * The Feather in colour, as on the web (GoldFeather): our own drawn gold
 * feather (the Plus badge `plus_24m`), the currency that raises servers and
 * teams (owner, 2026-12-10: our ready-made feathers, not a lightning bolt).
 * Cropped to the feather so it fills its box.
 */
export function GoldFeather({ size = iconSize.lg }: { size?: number; id?: string }) {
  return <BadgeMark id="plus_24m" size={size} crop />;
}
