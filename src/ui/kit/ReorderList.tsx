/**
 * A short list whose rows are put in order by dragging (poll answers and the
 * like; owner 2026-12-02: by touch, not a menu with Move up / Move down).
 * Every row has a grip (`handle` in renderItem): hold it and the row lifts,
 * follows the finger up or down, the others make way, and on letting go it
 * slides into its place. One tick when it reaches a new place. Screen
 * readers get Move up / Move down on the grip.
 *
 * Rows are one height (`rowHeight`, `gap` between them). Reduce motion: the
 * rows still follow the finger, but make way and settle at once, unscaled.
 */
import { useLingui } from "@lingui/react/macro";
import { type ReactNode, useCallback, useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { type SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/theme/ThemeProvider";

import { Icon } from "../Icon";
import { haptics } from "./haptics";
import { PRESS_SPRING, useReduceMotion } from "./motion";
import { dropSlot, makeWay } from "./reorderMath";

type Shared = { from: SharedValue<number>; to: SharedValue<number>; dy: SharedValue<number> };

export function ReorderList<T>({
  items,
  keyOf,
  rowHeight,
  gap = 8,
  onMove,
  renderItem,
  handleLabel,
  testID,
}: {
  items: T[];
  keyOf: (item: T) => string;
  rowHeight: number;
  gap?: number;
  onMove: (from: number, to: number) => void;
  /** draw a row; put `handle` where its grip belongs */
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode;
  /** the grip's name for screen readers (e.g. "Move answer 2") */
  handleLabel: (index: number) => string;
  testID?: string;
}) {
  const from = useSharedValue(-1);
  const to = useSharedValue(-1);
  const dy = useSharedValue(0);
  const shared = useMemo(() => ({ from, to, dy }), [from, to, dy]);
  const latest = useRef(onMove);
  useEffect(() => {
    latest.current = onMove;
  });
  // the list is drawn again in its new order, then the drag lets go (no row jumps back first)
  const commit = useCallback(
    (a: number, b: number) => {
      if (a !== b) latest.current(a, b);
      requestAnimationFrame(() => {
        from.set(-1);
        to.set(-1);
        dy.set(0);
      });
    },
    [from, to, dy],
  );
  return (
    <View testID={testID} style={{ gap }}>
      {items.map((item, index) => (
        <ReorderRow
          key={keyOf(item)}
          index={index}
          count={items.length}
          pitch={rowHeight + gap}
          shared={shared}
          commit={commit}
          label={handleLabel(index)}
          render={(handle) => renderItem(item, index, handle)}
        />
      ))}
    </View>
  );
}

function ReorderRow({
  index,
  count,
  pitch,
  shared,
  commit,
  label,
  render,
}: {
  index: number;
  count: number;
  pitch: number;
  shared: Shared;
  commit: (from: number, to: number) => void;
  label: string;
  render: (handle: ReactNode) => ReactNode;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const { from, to, dy } = shared;
  // how far this row makes way, eased once per change of the held row's place
  const shift = useSharedValue(0);
  const lift = useSharedValue(1);
  useAnimatedReaction(
    () => makeWay(index, from.get(), to.get(), pitch),
    (next, before) => {
      if (next === before) return;
      shift.set(reduce || from.get() < 0 ? next : withTiming(next, { duration: 150 }));
    },
    [index, pitch, reduce],
  );
  useAnimatedReaction(
    () => from.get() === index,
    (held, before) => {
      if (held === before) return;
      lift.set(reduce ? 1 : withSpring(held ? 1.02 : 1, PRESS_SPRING));
    },
    [index, reduce],
  );
  const style = useAnimatedStyle(() => {
    const held = from.get() === index;
    return {
      transform: [{ translateY: held ? dy.get() : shift.get() }, { scale: lift.get() }],
      zIndex: held ? 10 : 0,
      elevation: held ? 6 : 0,
      shadowOpacity: held ? 0.25 : 0,
    };
  });

  const config = useMemo(() => {
    const lifted = () => haptics.medium();
    const tick = () => haptics.selection();
    return {
      // the grip moves the row as soon as the finger does (a scroll starts elsewhere)
      activeOffsetY: [-4, 4] as [number, number],
      failOffsetX: [-24, 24] as [number, number],
      shouldCancelWhenOutside: false,
      onActivate: () => {
        "worklet";
        from.set(index);
        to.set(index);
        dy.set(0);
        scheduleOnRN(lifted);
      },
      onUpdate: (e: { translationY: number }) => {
        "worklet";
        if (from.get() !== index) return;
        dy.set(e.translationY);
        const slot = dropSlot(index, e.translationY, pitch, count);
        if (slot !== to.get()) {
          to.set(slot);
          scheduleOnRN(tick);
        }
      },
      onDeactivate: (e: { canceled: boolean }) => {
        "worklet";
        if (from.get() !== index) return;
        const target = e.canceled ? index : to.get();
        // into its exact place first (the finger may have stopped up to half a row off)
        const slot = (target - index) * pitch;
        if (reduce) {
          dy.set(slot);
          scheduleOnRN(commit, index, target);
          return;
        }
        dy.set(
          withTiming(slot, { duration: 120 }, (finished) => {
            "worklet";
            if (finished) scheduleOnRN(commit, index, target);
          }),
        );
      },
    };
  }, [index, count, pitch, reduce, from, to, dy, commit]);
  const pan = usePanGesture(config);

  const handle = (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityActions={[
          ...(index > 0 ? [{ name: "moveUp", label: t`Move up` }] : []),
          ...(index < count - 1 ? [{ name: "moveDown", label: t`Move down` }] : []),
        ]}
        onAccessibilityAction={(e) => {
          const by = e.nativeEvent.actionName === "moveUp" ? -1 : 1;
          const target = index + by;
          if (target >= 0 && target < count) commit(index, target);
        }}
        style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <Icon name="dots-six-vertical" size="lg" color={palette.iconMuted} />
      </View>
    </GestureDetector>
  );

  return <Animated.View style={[{ shadowColor: palette.shadow, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }, style]}>{render(handle)}</Animated.View>;
}
