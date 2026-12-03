import { Image } from "expo-image";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { isRTL } from "@/ui/kit/direction";

import { MEMBER_ROW, PLATE_RATIO, plateCoverStops } from "./plate";

/**
 * A nameplate behind a member row (web MemberSidebar `nameplateLayer` +
 * `.z-plate`), at the art's own shape and never wider than the row. On the
 * web it fills a narrow sidebar row; a phone's row is about twice as wide, so
 * here it takes the row's whole height and runs to its end edge, a band under
 * the row rather than a box floating at its end (owner, 2026-12-03). The
 * art fills it (`100% 100%`) and comes in from the start: a faint trace under
 * the avatar and the name, whole from the middle to the emblem. In
 * right-to-left the whole plate is mirrored (web `.z-plate:dir(rtl)`).
 *
 * `ground` is the colour under the row (the page, or the filled box): the
 * web's mask is drawn here as a cover in that colour over the art.
 * Drawn under the row's pressable, so a pressed row's box covers it, as on
 * the web.
 */
export function MemberPlate({ uri, ground, row = MEMBER_ROW }: { uri: string; ground: string; row?: number }) {
  const rtl = isRTL();
  const id = `plate${useId().replace(/[^A-Za-z0-9]/g, "")}`;
  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      // the row's width less 8 px each side: the plate keeps to its end and shrinks to fit
      // a phone row is about twice the web sidebar's, where the plate fills its row: here it takes
      // the row's whole height and runs to the edge, a band under the row rather than a box at its end
      style={{ position: "absolute", top: 0, height: row, start: 0, end: 0, flexDirection: "row", justifyContent: "flex-end" }}
    >
      {/* right-to-left mirrors the whole plate, art and fade, laid out as left-to-right */}
      <View testID="member-plate" style={{ height: row, aspectRatio: PLATE_RATIO, maxWidth: "100%", overflow: "hidden", transform: [{ scaleX: rtl ? -1 : 1 }] }}>
        <Image source={{ uri }} recyclingKey={uri} cachePolicy="memory-disk" contentFit="fill" accessibilityIgnoresInvertColors style={StyleSheet.absoluteFill} />
        {/* a pixel past each edge, so no column of the art peeks out beside the cover */}
        <Svg width="100%" height="100%" preserveAspectRatio="none" style={{ position: "absolute", top: -1, bottom: -1, start: -1, end: -1 }}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
              {plateCoverStops(false).map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={ground} stopOpacity={stop.opacity} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </View>
    </View>
  );
}
