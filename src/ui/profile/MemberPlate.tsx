import { Image } from "expo-image";
import { useId, useState } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { isRTL } from "@/ui/kit/direction";

import {
  MEMBER_ROW,
  fadeStart,
  fitRow,
  fitWhole,
  plateCoverStops,
} from "./plate";
import { usePlateDrawn } from "./plateMeasure";

/**
 * A nameplate behind a member row, as the web shows it on a computer
 * (MemberSidebar `nameplateLayer` + `.z-plate` + userStyle fitRow): a layer
 * filling the row's own box (`inset` in from each side, the row's full
 * height, the box's rounding). On it the drawing, its empty margin left out
 * (plateMeasure), is scaled to the row's height in its own proportions,
 * never squeezed, and held to the row's end; what is left at the start runs
 * under the avatar. The plate comes in from the start: a faint trace under
 * the avatar and the name, whole from the middle of the row to the emblem.
 * In right-to-left the whole layer is mirrored (web `.z-plate:dir(rtl)`).
 *
 * `ground` is the colour under the plate (the page, the filled box, or the
 * pressed row's highlight): the web's mask is drawn here as a cover in that
 * colour over the art. Drawn inside the row over its pressed highlight, so a
 * pressed row keeps its plate, as the web keeps it over a hovered row
 * (owner, 2026-12-03); `top` places it in the row's painted box.
 */
export function MemberPlate({
  uri,
  ground,
  row = MEMBER_ROW,
  inset = 8,
  radius = 10,
  top = 0,
}: {
  uri: string;
  ground: string;
  row?: number;
  inset?: number;
  radius?: number;
  top?: number;
}) {
  const rtl = isRTL();
  const id = `plate${useId().replace(/[^A-Za-z0-9]/g, "")}`;
  const drawn = usePlateDrawn(uri);
  const [width, setWidth] = useState(0);
  // the web waits the moment the measure takes rather than jump into place
  if (drawn === undefined) return null;
  const fit = drawn ? fitRow(drawn, row) : fitWhole(0, 0, row);
  const from = fadeStart(fit, width);
  return (
    <View
      testID="member-plate"
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      // laid out as left to right and mirrored whole in right to left, art and fade together
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        position: "absolute",
        top,
        height: row,
        start: inset,
        end: inset,
        borderRadius: radius,
        overflow: "hidden",
        direction: "ltr",
        transform: [{ scaleX: rtl ? -1 : 1 }],
        opacity: width ? 1 : 0,
      }}
    >
      <Image
        source={{ uri }}
        key={uri}
        recyclingKey={uri}
        cachePolicy="memory-disk"
        contentFit="fill"
        accessibilityIgnoresInvertColors
        style={{
          position: "absolute",
          right: fit.end,
          top: fit.top,
          width: fit.width,
          height: fit.height,
        }}
      />
      {/* the ground before the drawing starts, then the fade from there to the middle of what is left */}
      {from > 0 ? (
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: from + 1,
            backgroundColor: ground,
          }}
        />
      ) : null}
      {/* a pixel past each edge, so no column of the art peeks out beside the cover */}
      <Svg
        width={Math.max(0, width - from) + 2}
        height={row + 2}
        preserveAspectRatio="none"
        style={{ position: "absolute", top: -1, left: from - 1 }}
      >
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            {plateCoverStops(false).map((stop) => (
              <Stop
                key={stop.offset}
                offset={stop.offset}
                stopColor={ground}
                stopOpacity={stop.opacity}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
