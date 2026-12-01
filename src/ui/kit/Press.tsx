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
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { type GestureResponderEvent, Pressable, type PressableProps, type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/theme/ThemeProvider";

import { notePress } from "./anchor";
import { buzz, type HapticKind } from "./haptics";
import { CAN_HOVER, Hover } from "./hover";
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

type RowProps = PressProps & {
  /** the pressed colour (a palette token: navHover, navSelected, field) */
  highlight: string;
  /** the pointer's hover tint (default palette.navHover; "transparent" when the row draws its own) */
  hover?: string;
  /** ms before the highlight shows; 0 for rows outside a scroll view */
  delay?: number;
  /** scale up a little while a long press opens its menu */
  lift?: boolean;
};

type Radius = Pick<ViewStyle, "borderRadius" | "borderTopStartRadius" | "borderTopEndRadius" | "borderBottomStartRadius" | "borderBottomEndRadius">;

/**
 * A colour layer that fades to 1 while `on` and back to 0 after (90 ms in,
 * 200 ms out); `onGone` is told once it has faded out. Rows mount it only
 * while pressed, so an idle row holds no shared value or animated style.
 */
function FadeLayer({ on, color, radius, onGone }: { on: boolean; color: string; radius: Radius; onGone?: () => void }) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    if (on) opacity.set(withTiming(1, { duration: 90 }));
    else
      opacity.set(
        withTiming(0, { duration: 200 }, (finished) => {
          "worklet";
          if (finished && onGone) scheduleOnRN(onGone);
        }),
      );
  }, [on, opacity, onGone]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, radius, { backgroundColor: color }, style]} />;
}

/**
 * The row itself. `liftStyle`, `onLift` and `onDrop` come from LiftRow when
 * the row lifts on a long press; without them it is a plain Pressable.
 */
function RowBase({
  highlight,
  hover,
  delay = 80,
  haptic,
  lift: _lift,
  style,
  children,
  onPressIn,
  onPressOut,
  onPress,
  onLongPress,
  onHoverIn,
  onHoverOut,
  liftStyle,
  onLift,
  onDrop,
  ...rest
}: RowProps & { liftStyle?: ReturnType<typeof useAnimatedStyle>; onLift?: () => void; onDrop?: () => void }) {
  const { palette } = useTheme();
  const [state, setState] = usePressState();
  // the highlight layer is there from the press until it has faded out
  const [lit, setLit] = useState(false);
  const unlight = useCallback(() => setLit(false), []);
  const onHover = (hovered: boolean) => setState((x) => (x.hovered === hovered ? x : { ...x, hovered }));
  const resolved = StyleSheet.flatten(resolve(style, state)) ?? {};
  const radius: Radius = {
    borderRadius: resolved.borderRadius,
    borderTopStartRadius: resolved.borderTopStartRadius,
    borderTopEndRadius: resolved.borderTopEndRadius,
    borderBottomStartRadius: resolved.borderBottomStartRadius,
    borderBottomEndRadius: resolved.borderBottomEndRadius,
  };
  const pressProps: PressableProps = {
    ...rest,
    unstable_pressDelay: delay,
    onPressIn: (e: GestureResponderEvent) => {
      setState((x) => ({ ...x, pressed: true }));
      setLit(true);
      onPressIn?.(e);
    },
    onPressOut: (e: GestureResponderEvent) => {
      setState((x) => ({ ...x, pressed: false }));
      onDrop?.();
      onPressOut?.(e);
    },
    onHoverIn,
    onHoverOut,
    onPress: onPress
      ? (e: GestureResponderEvent) => {
          if (haptic) buzz(haptic);
          onPress(e);
        }
      : undefined,
    onLongPress: onLongPress
      ? (e: GestureResponderEvent) => {
          buzz("medium");
          // where the finger is: a wide screen opens the menu there (kit/Sheet)
          notePress(e.nativeEvent.pageX, e.nativeEvent.pageY);
          onLift?.();
          onLongPress(e);
        }
      : undefined,
  };
  const layers = (
    <>
      {/* the pointer's hover tint: only a device that can hover has the layer */}
      {CAN_HOVER ? <FadeLayer on={state.hovered} color={hover ?? palette.navHover} radius={radius} /> : null}
      {lit ? <FadeLayer on={state.pressed} color={highlight} radius={radius} onGone={unlight} /> : null}
      {resolve(children, state)}
    </>
  );
  return (
    <Hover onChange={onHover}>
      {liftStyle ? (
        <AnimatedPressable {...pressProps} style={[resolved, liftStyle]}>
          {layers}
        </AnimatedPressable>
      ) : (
        <Pressable {...pressProps} style={resolved}>
          {layers}
        </Pressable>
      )}
    </Hover>
  );
}

/** A row that lifts (scale 1.02, spring) while a long press opens its menu */
function LiftRow(props: RowProps) {
  const s = useSharedValue(1);
  const liftStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return <RowBase {...props} liftStyle={liftStyle} onLift={() => s.set(withSpring(1.02, PRESS_SPRING))} onDrop={() => s.set(withSpring(1, PRESS_SPRING))} />;
}

/**
 * A list row: delayed highlight that fades, hover layer, long-press lift.
 * Only a row that can lift (it has `onLongPress`, `lift` is on and reduce
 * motion is off) holds a shared value while idle; the highlight's layer is
 * mounted per press. Gaining or losing `onLongPress` remounts the row.
 */
export function PressableRow(props: RowProps) {
  const reduce = useReduceMotion();
  const lifts = !!props.onLongPress && props.lift !== false && !reduce;
  return lifts ? <LiftRow {...props} /> : <RowBase {...props} />;
}

/**
 * A Pressable whose `style` and `children` may read `hovered` (an iPad
 * pointer or mouse over it), with no press animation. React Native's own
 * Pressable has no hover state on iPadOS and no `hovered` in its types.
 */
export function HoverPress(props: PressProps) {
  return <PressScale scale={1} {...props} />;
}
