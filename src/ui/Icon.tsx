import { memo, useId } from "react";
import Svg, { Circle, Ellipse, G, Line, Mask, Path, Polygon, Polyline, Rect } from "react-native-svg";

import { ICON_FIXES } from "./iconFixes";
import { ICON_CUTS, ICONS, type IconName as LineIconName, type IconShape } from "./icons.generated";
import { isRTL } from "./kit/direction";
import { LOGO_B_PATH } from "./logoPath";
import { type IconSizeToken, iconSize } from "@/theme/tokens";

/** A line icon, or "rules": the one solid glyph (web RulesIcon) */
export type IconName = LineIconName | "rules";

/**
 * The rules book (web RulesIcon, drawn for Zrzur): a solid cover with the
 * tick cut out, its pages running out of the spine. The one solid glyph among
 * the line icons, so the rules room stands out.
 */
const RULES_PATH =
  "M6 2H14A3 3 0 0 1 17 5V14.5A3 3 0 0 1 14 17.5H5V18A1.5 1.5 0 0 0 6.5 19.5H18.5A0.5 0.5 0 0 0 19 19V5A1 1 0 0 1 21 5V19A2.5 2.5 0 0 1 18.5 21.5H6.5A3.5 3.5 0 0 1 3 18V5A3 3 0 0 1 6 2ZM7.28 8.72L8.9 10.33L12.72 6.52A1.25 1.25 0 0 1 14.48 8.28L8.9 13.87L5.52 10.48A1.25 1.25 0 0 1 7.28 8.72Z";

/**
 * Icons that point somewhere turn around in right-to-left (web: the chevron
 * and arrow icons mirror under `:dir(rtl)`). Clocks, refresh arrows, pencils,
 * lists, media play/pause and logos keep their direction.
 */
export const MIRRORED = new Set<string>([
  "arrow-left",
  "arrow-right",
  "arrow-up-left",
  "arrow-bend-up-left",
  "arrow-bend-up-right",
  "arrow-u-up-left",
  "arrow-u-up-right",
  "caret-left",
  "caret-right",
  "caret-double-left",
  "caret-double-right",
  "paper-plane-tilt",
  "sign-in",
  "sign-out",
]);

const n = (v: string | number | undefined) => (v === undefined ? undefined : Number(v));

function Shape({ s, color, cut }: { s: IconShape; color: string; /** the mask of the icon's cut */ cut?: string }) {
  const common = {
    stroke: s.stroke ?? color,
    strokeWidth: s.line ?? 1.5,
    strokeLinecap: s.cap,
    strokeLinejoin: s.join,
    fill: s.fill === "current" ? color : "none",
    fillRule: s.rule,
    clipRule: s.rule,
    ...(cut && s.cut ? { mask: `url(#${cut})` } : undefined),
  } as const;
  switch (s.t) {
    case "path":
      return <Path d={String(s.d)} {...common} />;
    case "circle":
      return <Circle cx={n(s.cx)} cy={n(s.cy)} r={n(s.r)} {...common} />;
    case "ellipse":
      return <Ellipse cx={n(s.cx)} cy={n(s.cy)} rx={n(s.rx)} ry={n(s.ry)} {...common} />;
    case "rect":
      return <Rect x={n(s.x)} y={n(s.y)} width={n(s.width)} height={n(s.height)} rx={n(s.rx)} ry={n(s.ry)} {...common} />;
    case "line":
      return <Line x1={n(s.x1)} y1={n(s.y1)} x2={n(s.x2)} y2={n(s.y2)} {...common} />;
    case "polyline":
      return <Polyline points={String(s.points)} {...common} />;
    case "polygon":
      return <Polygon points={String(s.points)} {...common} />;
  }
}

/** What is cut out of the solid shapes: black on a white ground. The id is this icon's own, so two on a screen never share one. */
function Cut({ id, shapes }: { id: string; shapes: readonly IconShape[] }) {
  return (
    <Mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={24} height={24}>
      <Rect width={24} height={24} fill="#fff" />
      {shapes.map((s, i) => (
        <Shape key={i} s={s} color="#000" />
      ))}
    </Mask>
  );
}

/** The web app's icons (Hugeicons stroke rounded, 1.5 px, and Zrzur's own) */
export const Icon = memo(function Icon({ name, size: sizeProp = "lg", color, mirror }: { name: IconName; /** a step of iconSize (src/theme/tokens.ts); a number only for sizes computed from a layout */ size?: IconSizeToken | number; color: string; /** override the list (true = always flip in RTL) */ mirror?: boolean }) {
  const size = typeof sizeProp === "number" ? sizeProp : iconSize[sizeProp];
  const id = `cut${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const cuts = name === "rules" ? undefined : ICON_CUTS[name];
  const flip = (mirror ?? MIRRORED.has(name)) && isRTL();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
      aria-hidden
    >
      {name === "rules" ? (
        <Path d={RULES_PATH} fill={color} fillRule="evenodd" />
      ) : name === "robot" ? (
        // bots carry the Zrzur mark, never a robot (web and desktop BotIcon)
        <G transform={`scale(${24 / 256})`}>
          <Path d={LOGO_B_PATH} fill={color} fillRule="evenodd" />
        </G>
      ) : (
        <>
          {cuts ? <Cut id={id} shapes={cuts} /> : null}
          {((ICON_FIXES[name] ?? ICONS[name]) as readonly IconShape[]).map((s, i) => (
            <Shape key={i} s={s} color={color} cut={cuts && id} />
          ))}
        </>
      )}
    </Svg>
  );
});
