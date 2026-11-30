/**
 * ContextMenu: long press on something that is not a list row (server
 * icons in the rail, chips, cards). The element shrinks a little under the
 * finger, lifts (scale 1.04) when the press is long enough (300 ms), gives
 * a medium haptic and calls `onOpen`, which shows the menu (the app's
 * Sheet-based menus; on a wide screen the menu opens at the finger, see
 * kit/anchor). Taps still reach the child's own onPress; once the
 * long press fires, the tap is cancelled. Reduce motion: no scaling, the
 * haptic stays.
 *
 * List rows get the same lift through PressableRow's onLongPress.
 *
 * The native SwiftUI menu from @expo/ui was looked at: it needs the trigger
 * to be a SwiftUI Host wrapping the React Native row, which inside
 * recycled FlashList cells sizes and recycles badly, and its system styling
 * cannot follow the web look; so the Reanimated version is used everywhere.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { GestureDetector, useLongPressGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/theme/ThemeProvider";
import { layout } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { notePress } from "./anchor";
import { buzz } from "./haptics";
import { PRESS_SPRING, useReduceMotion } from "./motion";
import { PressableRow } from "./Press";
import { AText } from "./Text";

/** How long a press must last before the menu opens (ms; matches the rows) */
export const MENU_DELAY = 300;

export function ContextMenu({ onOpen, children, enabled = true, lift = 1.04 }: { onOpen: () => void; children: ReactNode; enabled?: boolean; lift?: number }) {
  const reduce = useReduceMotion();
  const scale = useSharedValue(1);
  const open = (x: number, y: number) => {
    buzz("medium");
    // where the finger is: a wide screen opens the menu there (kit/Sheet)
    notePress(x, y);
    onOpen();
  };
  const press = useLongPressGesture({
    enabled,
    minDuration: MENU_DELAY,
    maxDistance: 10,
    onBegin: () => {
      "worklet";
      if (!reduce) scale.set(withTiming(0.97, { duration: MENU_DELAY }));
    },
    onActivate: (e) => {
      "worklet";
      if (!reduce) scale.set(withSpring(lift, PRESS_SPRING));
      scheduleOnRN(open, e.absoluteX, e.absoluteY);
    },
    onFinalize: () => {
      "worklet";
      scale.set(withSpring(1, PRESS_SPRING));
    },
  });
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <GestureDetector gesture={press}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}

/**
 * One row of a menu sheet (web phone menus: FloatingManager + ContextMenu,
 * 2026-11-29): 50 px, 16 px side padding, an 18 px icon in a 20 px slot,
 * 14 px to a 16/500 label, a hairline between rows. Put them in a RowGroup;
 * each group is one card of the menu.
 */
export function MenuRow({ icon, label, onPress, danger, first, testID }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; first?: boolean; testID?: string }) {
  const { palette } = useTheme();
  return (
    <PressableRow
      testID={testID}
      accessibilityRole="button"
      highlight={palette.navSelected}
      onPress={onPress}
      style={{
        minHeight: 50,
        paddingHorizontal: layout.boxPadding,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.divider,
      }}
    >
      <View style={{ width: 20, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size="menu" color={danger ? palette.danger : palette.iconNeutral} />
      </View>
      <AText variant="bodyLargeTight" weight="medium" color={danger ? palette.danger : palette.fg} numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </AText>
    </PressableRow>
  );
}
