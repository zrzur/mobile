/**
 * Press feedback for every tappable thing.
 *
 * PressScale: buttons, chips, tabs and cards outside lists. The press is
 * instant; the element springs down to `scale` (0.96 default) and back.
 * With reduce motion it dims to 0.7 instead of scaling.
 *
 * PressableRow: rows inside scrolling lists. The highlight waits 80 ms, so
 * starting a scroll never flashes it (iOS table behaviour), then fades in
 * (90 ms) and out (200 ms) as a colour layer behind the content. A pointer
 * (iPad trackpad or mouse) hovering shows the web's hover tint (`hover`,
 * palette.navHover by default) on its own layer.
 * `onLongPress` lifts the row (scale 1.02, reduce motion: none) and gives a
 * medium haptic before calling it, which is what ContextMenu builds on.
 *
 * Both take the usual Pressable props. `style` and `children` may be
 * functions of `{ pressed, hovered }` (hovered: a pointer is over it, iPadOS
 * trackpad or mouse); `haptic` fires on press.
 */
import { type ReactNode, useState } from "react";
import { type GestureResponderEvent, Pressable, type PressableProps, type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";

import { notePress } from "./anchor";
import { buzz, type HapticKind } from "./haptics";
import { Hover } from "./hover";
import { PRESS_SPRING, useReduceMotion } from "./motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type State = { pressed: boolean; hovered: boolean };
type StyleProp2 = StyleProp<ViewStyle> | ((state: State) => StyleProp<ViewStyle>);
type ChildrenProp = ReactNode | ((state: State) => ReactNode);

export type PressProps = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp2;
  children?: ChildrenProp;
  /** haptic on press (none by default) */
  haptic?: HapticKind;
};

function usePressState() {
  const [state, setState] = useState<State>({ pressed: false, hovered: false });
  return [state, setState] as const;
}

const resolve = <T,>(value: T | ((s: State) => T), state: State): T => (typeof value === "function" ? (value as (s: State) => T)(state) : value);

/** Spring-scale press feedback for buttons, chips, tabs and cards */
export function PressScale({
  scale = 0.96,
  haptic,
  style,
  children,
  onPressIn,
  onPressOut,
  onPress,
  onHoverIn,
  onHoverOut,
  disabled,
  ...rest
}: PressProps & {
  /** pressed size; 0.96 for buttons, 0.97 for cards, 0.94 for small round tabs */
  scale?: number;
}) {
  const reduce = useReduceMotion();
  const [state, setState] = usePressState();
  const s = useSharedValue(1);
  const o = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }], opacity: o.get() }));
  const onHover = (hovered: boolean) => setState((x) => (x.hovered === hovered ? x : { ...x, hovered }));
  return (
    <Hover onChange={onHover}>
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onHoverIn={onHoverIn}
      onHoverOut={onHoverOut}
      onPressIn={(e: GestureResponderEvent) => {
        setState((x) => ({ ...x, pressed: true }));
        if (reduce) o.set(withTiming(0.7, { duration: 90 }));
        else s.set(withSpring(scale, PRESS_SPRING));
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setState((x) => ({ ...x, pressed: false }));
        o.set(withTiming(1, { duration: 200 }));
        s.set(withSpring(1, PRESS_SPRING));
        onPressOut?.(e);
      }}
      onPress={
        onPress
          ? (e: GestureResponderEvent) => {
              if (haptic) buzz(haptic);
              onPress(e);
            }
          : undefined
      }
      style={[resolve(style, state), anim]}
    >
      {resolve(children, state)}
    </AnimatedPressable>
    </Hover>
  );
}

/** A list row: delayed highlight that fades, hover layer, long-press lift */
export function PressableRow({
  highlight,
  hover,
  delay = 80,
  haptic,
  lift = true,
  style,
  children,
  onPressIn,
  onPressOut,
  onPress,
  onLongPress,
  onHoverIn,
  onHoverOut,
  ...rest
}: PressProps & {
  /** the pressed colour (a palette token: navHover, navSelected, field) */
  highlight: string;
  /** the pointer's hover tint (default palette.navHover; "transparent" when the row draws its own) */
  hover?: string;
  /** ms before the highlight shows; 0 for rows outside a scroll view */
  delay?: number;
  /** scale up a little while a long press opens its menu */
  lift?: boolean;
}) {
  const reduce = useReduceMotion();
  const { palette } = useTheme();
  const [state, setState] = usePressState();
  const layer = useSharedValue(0);
  const hoverLayer = useSharedValue(0);
  const hoverStyle = useAnimatedStyle(() => ({ opacity: hoverLayer.get() }));
  const onHover = (hovered: boolean) => setState((x) => (x.hovered === hovered ? x : { ...x, hovered }));
  const s = useSharedValue(1);
  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.get() }));
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  const resolved = StyleSheet.flatten(resolve(style, state)) ?? {};
  const radius = {
    borderRadius: resolved.borderRadius,
    borderTopStartRadius: resolved.borderTopStartRadius,
    borderTopEndRadius: resolved.borderTopEndRadius,
    borderBottomStartRadius: resolved.borderBottomStartRadius,
    borderBottomEndRadius: resolved.borderBottomEndRadius,
  };
  return (
    <Hover value={hoverLayer} onChange={onHover}>
    <AnimatedPressable
      {...rest}
      unstable_pressDelay={delay}
      onPressIn={(e: GestureResponderEvent) => {
        setState((x) => ({ ...x, pressed: true }));
        layer.set(withTiming(1, { duration: 90 }));
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setState((x) => ({ ...x, pressed: false }));
        layer.set(withTiming(0, { duration: 200 }));
        s.set(withSpring(1, PRESS_SPRING));
        onPressOut?.(e);
      }}
      onHoverIn={onHoverIn}
      onHoverOut={onHoverOut}
      onPress={
        onPress
          ? (e: GestureResponderEvent) => {
              if (haptic) buzz(haptic);
              onPress(e);
            }
          : undefined
      }
      onLongPress={
        onLongPress
          ? (e: GestureResponderEvent) => {
              buzz("medium");
              // where the finger is: a wide screen opens the menu there (kit/Sheet)
              notePress(e.nativeEvent.pageX, e.nativeEvent.pageY);
              if (lift && !reduce) s.set(withSpring(1.02, PRESS_SPRING));
              onLongPress(e);
            }
          : undefined
      }
      style={[resolved, rowStyle]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, radius, { backgroundColor: hover ?? palette.navHover }, hoverStyle]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, radius, { backgroundColor: highlight }, layerStyle]} />
      {resolve(children, state)}
    </AnimatedPressable>
    </Hover>
  );
}

/**
 * A Pressable whose `style` and `children` may read `hovered` (an iPad
 * pointer or mouse over it), with no press animation. React Native's own
 * Pressable has no hover state on iPadOS and no `hovered` in its types.
 */
export function HoverPress(props: PressProps) {
  return <PressScale scale={1} {...props} />;
}
