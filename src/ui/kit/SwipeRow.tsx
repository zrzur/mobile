/**
 * SwipeRow: swipe a list row sideways to reveal actions (iOS Mail style).
 *
 *   <SwipeRow start={[markRead]} end={[close, mute]}>{row}</SwipeRow>
 *
 * - `start` actions sit at the start edge (left in English, right in
 *   Arabic) and show when the row is pulled toward the end; `end` actions
 *   the other way. Each list goes from the edge inward; the first is the
 *   edge action.
 * - A full swipe (past 55 % of the row) runs the edge action of that side
 *   when `full` is set for it; a tick when it arms, a success tap when it
 *   runs. A partial swipe opens the buttons; tapping one runs it and closes.
 * - Up-and-down movement stays a scroll; the first 24 px from the screen's
 *   back edge belong to the system back-swipe.
 * - One row open at a time; `closeSwipeRows()` closes it (call it when the
 *   list starts scrolling). A tap on an open row closes it.
 * - Colours come from palette tokens (`color` the fill, `ink` the icon and
 *   label). Letting go settles with a spring that keeps the finger's speed;
 *   reduce motion: a short ease.
 * - Speed: the trays slide in by transform (no width animation, so no
 *   re-layout per frame), the buttons are Gesture Handler pressables (they
 *   hit-test where they are drawn), and the gesture's config is memoised.
 * - VoiceOver cannot swipe: spread `swipeA11y(actions)` on the row's own
 *   pressable so the same actions are in its actions rotor.
 */
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type AccessibilityActionEvent, I18nManager, Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, Pressable as GesturePressable, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/theme/ThemeProvider";

import { Icon, type IconName } from "../Icon";
import { haptics } from "./haptics";
import { settle, useReduceMotion } from "./motion";
import { AText } from "./Text";
import { radius } from "@/theme/tokens";
import { ACTION_WIDTH, backEdgeSlop, fullSwipeArmed, logicalOffset, settleSwipe, swipeOffset, trayShift } from "./swipeMath";

export type SwipeAction = {
  key: string;
  label: string;
  icon: IconName;
  /** fill colour (a palette token) */
  color: string;
  /** icon and label colour on the fill */
  ink: string;
  onPress: () => void;
  testID?: string;
};

/** the open row's close function (one open row at a time) */
const openRow: { close: (() => void) | null } = { close: null };

function claimOpen(close: () => void) {
  if (openRow.close && openRow.close !== close) openRow.close();
  openRow.close = close;
}

function releaseOpen(close: () => void) {
  if (openRow.close === close) openRow.close = null;
}

/** Close the open swipe row, if any */
export function closeSwipeRows() {
  openRow.close?.();
  openRow.close = null;
}

/** Accessibility actions for the same buttons (spread on the row's pressable) */
export function swipeA11y(actions: SwipeAction[], extra: { name: string; label?: string }[] = [], onExtra?: (name: string) => void) {
  return {
    accessibilityActions: [...extra, ...actions.map((a) => ({ name: a.key, label: a.label }))],
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      const name = e.nativeEvent.actionName;
      const action = actions.find((a) => a.key === name);
      if (action) action.onPress();
      else onExtra?.(name);
    },
  };
}

export function SwipeRow({
  start = [],
  end = [],
  fullStart = false,
  fullEnd = false,
  enabled = true,
  background,
  children,
}: {
  /** the row's own fill, so the buttons only show beside it (default: frame) */
  background?: string;
  start?: SwipeAction[];
  end?: SwipeAction[];
  /** a full swipe toward the end runs start[0] */
  fullStart?: boolean;
  /** a full swipe toward the start runs end[0] */
  fullEnd?: boolean;
  enabled?: boolean;
  children: ReactNode;
}) {
  const { palette } = useTheme();
  const rtl = I18nManager.isRTL;
  const reduce = useReduceMotion();
  const startWidth = start.length * ACTION_WIDTH;
  const endWidth = end.length * ACTION_WIDTH;
  const offset = useSharedValue(0);
  const base = useSharedValue(0);
  const width = useSharedValue(0);
  const armed = useSharedValue(0);
  const [open, setOpen] = useState(false);

  // the latest props, read when they are needed: a new array or callback each
  // render must not make a new close function (the open-row slot compares it)
  // or a new gesture config (which re-sends it to native)
  const latest = useRef({ start, end, reduce });
  useEffect(() => {
    latest.current = { start, end, reduce };
  });

  /** One stable close for the row's whole life: the open-row slot finds it again */
  const close = useCallback(() => {
    offset.set(settle(0, 0, latest.current.reduce));
    setOpen(false);
  }, [offset]);
  const opened = useCallback(() => {
    claimOpen(close);
    setOpen(true);
  }, [close]);
  const closed = useCallback(() => {
    releaseOpen(close);
    setOpen(false);
  }, [close]);
  // a row that goes away (scrolled out, deleted) gives up the slot
  useEffect(() => () => releaseOpen(close), [close]);
  const commit = useCallback((side: number) => {
    const { start: s, end: e } = latest.current;
    const action = side > 0 ? s[0] : e[0];
    haptics.success();
    action?.onPress();
  }, []);

  const config = useMemo(() => {
    const tick = () => haptics.selection();
    return {
      enabled: enabled && (startWidth > 0 || endWidth > 0),
      activeOffsetX: [-10, 10] as [number, number],
      failOffsetY: [-10, 10] as [number, number],
      // the back-swipe edge stays the system's (left in LTR, right in RTL)
      hitSlop: backEdgeSlop(rtl),
      onActivate: () => {
        "worklet";
        base.set(offset.get());
      },
      onUpdate: (e: { translationX: number }) => {
        "worklet";
        const raw = base.get() + logicalOffset(e.translationX, rtl);
        const next = swipeOffset(raw, startWidth, endWidth, width.get(), fullStart, fullEnd);
        offset.set(next);
        const full = (next > 0 && fullStart) || (next < 0 && fullEnd) ? fullSwipeArmed(next, width.get()) : false;
        // arming and disarming the full swipe are the decision points: one tick each
        if (full !== !!armed.get()) scheduleOnRN(tick);
        armed.set(full ? 1 : 0);
      },
      onDeactivate: (e: { velocityX: number }) => {
        "worklet";
        const now = offset.get();
        const speed = logicalOffset(e.velocityX, rtl);
        if (armed.get()) {
          armed.set(0);
          offset.set(settle(0, speed, reduce));
          scheduleOnRN(commit, now > 0 ? 1 : -1);
          scheduleOnRN(closed);
          return;
        }
        const to = settleSwipe(now, speed, startWidth, endWidth);
        // the spring carries on with the finger's speed (a fling lands softly)
        offset.set(settle(to, speed, reduce));
        scheduleOnRN(to === 0 ? closed : opened);
      },
    };
  }, [enabled, startWidth, endWidth, fullStart, fullEnd, rtl, reduce, base, offset, width, armed, commit, opened, closed]);
  const pan = usePanGesture(config);

  // each tray is as wide as the row and slides in over its edge (transform only)
  const startTray = useAnimatedStyle(() => ({ opacity: offset.get() > 0 ? 1 : 0, transform: [{ translateX: trayShift(offset.get(), width.get(), "start", rtl) }] }));
  const endTray = useAnimatedStyle(() => ({ opacity: offset.get() < 0 ? 1 : 0, transform: [{ translateX: trayShift(offset.get(), width.get(), "end", rtl) }] }));

  const button = (a: SwipeAction, i: number, side: "start" | "end") => (
    <GesturePressable
      key={a.key}
      testID={a.testID}
      accessibilityRole="button"
      accessibilityLabel={a.label}
      onPress={() => {
        close();
        a.onPress();
      }}
      // the edge action fills the rest of the tray, its label at the inner edge (it grows with a long pull)
      style={{ flexGrow: i === 0 ? 1 : 0, flexShrink: 0, width: i === 0 ? undefined : ACTION_WIDTH, flexDirection: "row", justifyContent: side === "start" ? "flex-end" : "flex-start", backgroundColor: a.color }}
    >
      <View style={{ width: ACTION_WIDTH, alignItems: "center", justifyContent: "center", gap: 4 }}>
        <Icon name={a.icon} size="xl" color={a.ink} />
        <AText variant="caption" weight="semibold" color={a.ink} numberOfLines={1}>
          {a.label}
        </AText>
      </View>
    </GesturePressable>
  );

  if (!startWidth && !endWidth) return <>{children}</>;
  return (
    <View
      onLayout={(e) => {
        width.set(e.nativeEvent.layout.width);
      }}
      style={{ overflow: "hidden" }}
    >
      {/* the row stays where it is and the buttons come in over its edge: sliding the row
          away hid its picture and name under the server rail (testers' screenshot) */}
      <GestureDetector gesture={pan}>
        <Animated.View style={{ backgroundColor: background ?? palette.frame }}>
          {children}
          {open ? <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} /> : null}
        </Animated.View>
      </GestureDetector>
      {startWidth ? (
        // drawn from the start edge inward: the edge action is first
        <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, start: 0, width: "100%", flexDirection: "row", overflow: "hidden", borderTopEndRadius: radius.md, borderBottomEndRadius: radius.md }, startTray]}>{start.map((a, i) => button(a, i, "start"))}</Animated.View>
      ) : null}
      {endWidth ? (
        <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, end: 0, width: "100%", flexDirection: "row-reverse", overflow: "hidden", borderTopStartRadius: radius.md, borderBottomStartRadius: radius.md }, endTray]}>{end.map((a, i) => button(a, i, "end"))}</Animated.View>
      ) : null}
    </View>
  );
}
