/**
 * The feather, Zrzur's own mark for Designs (web icons/FeatherIcon.tsx,
 * tone "plain"): one colour, three notches cut into the vane, the shaft.
 * Drawn here because the icon set has no feather.
 */
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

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

/** The outline of Zrzur's quill (web icons/FeatherIcon.tsx FEATHER_VANE) */
const VANE =
  "M7.5 16.5C6.4 10.2 11 4.6 20.5 3.5C20.1 7.6 18.7 10.6 16.6 12.6L14.4 12.3L15 14C12.7 15.7 10.2 16.6 7.5 16.5Z";

/**
 * The Feather in colour, as on the web (GoldFeather): the quill in warm gold,
 * the currency that raises servers and teams (owner, 2026-12-10: our feather,
 * not a lightning bolt, in a colour that looks great). Cropped to the quill so
 * it fills its box at any size.
 */
export function GoldFeather({ size = iconSize.lg, id = "gf" }: { size?: number; id?: string }) {
  return (
    <Svg width={size} height={size} viewBox="2.6 2.6 18.8 18.8" style={{ overflow: "visible" }} aria-hidden>
      <Defs>
        <LinearGradient id={`${id}v`} x1="20.5" y1="3.5" x2="7.5" y2="16.5" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFF6CC" />
          <Stop offset="0.3" stopColor="#FFD24D" />
          <Stop offset="0.7" stopColor="#FBAA1F" />
          <Stop offset="1" stopColor="#E8590C" />
        </LinearGradient>
        <LinearGradient id={`${id}s`} x1="10" y1="7" x2="13" y2="12" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.7} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d="M3.6 20.4L8.4 15.6" stroke="#7C2D12" strokeWidth={1.7} strokeLinecap="round" />
      <Path d="M3.6 20.4L8.4 15.6" stroke="#9A3412" strokeWidth={0.9} strokeLinecap="round" />
      <Path d={VANE} fill={`url(#${id}v)`} stroke="#7C2D12" strokeWidth={0.5} strokeLinejoin="round" />
      <Path d="M8.6 14.9C8.4 10.9 11.6 7 17.9 5.4C14 7.6 11.1 10.4 8.6 14.9Z" fill={`url(#${id}s)`} />
      <Path d="M8.4 15.6Q12.6 11.4 17.4 6.6" fill="none" stroke="#FFFBEA" strokeOpacity={0.9} strokeWidth={0.55} strokeLinecap="round" />
      <Path
        d="M11.6 12.4l-.7-2.1M13.7 10.4l-.4-2.3M15.6 8.5l-.2-2.1M12.5 13.4l2 .3M10.2 15l1.8.2"
        fill="none"
        stroke="#7C2D12"
        strokeOpacity={0.28}
        strokeWidth={0.3}
        strokeLinecap="round"
      />
    </Svg>
  );
}
