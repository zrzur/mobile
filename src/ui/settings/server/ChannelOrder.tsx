import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useState } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { type SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { describeError } from "@/auth/errorText";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { channelIcon } from "@/ui/app/ServerPanel";
import { AText } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit";
import { haptics } from "@/ui/kit/haptics";
import { PRESS_SPRING, useReduceMotion } from "@/ui/kit/motion";
import { editServer } from "@/ui/server/serverEdit";

import {
  categoriesToSave,
  clampTarget,
  defaultTouched,
  flatten,
  keepHidden,
  moveInFlat,
  type OrderedCategory,
  orderedCategories,
  sameOrder,
  stepCategory,
  type StoredCategory,
} from "./channelOrderLogic";
import { RowTool as Tool } from "./controls";

/** Every row of the reorder list is this tall, so a drag's place is its distance over this */
const ROW = 52;
/** A finger holds a row this long before it lifts (web touchHold) */
const HOLD_MS = 250;

function readOrder(server: Server): OrderedCategory[] {
  return orderedCategories(server.categories as StoredCategory[] | undefined, server.channels.map((c) => c.id));
}

/**
 * Reorder channels and categories by finger (web: the channel list's
 * drag, ServerSidebar + ordering.ts): hold a channel, drag it to its place
 * (under any category's heading), let go. Categories move a step at a time
 * with their arrows. Each change is saved at once; screen readers get
 * Move up and Move down on every channel.
 */
export function ChannelOrderList({ server, onDone }: { server: Server; onDone: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const [order, setOrder] = useState(() => readOrder(server));
  const [error, setError] = useState<string>();
  const from = useSharedValue(-1);
  const to = useSharedValue(-1);
  const dy = useSharedValue(0);
  const flat = flatten(order);

  const save = async (next: OrderedCategory[]) => {
    const before = order;
    if (sameOrder(before, next)) return;
    setOrder(next);
    setError(undefined);
    try {
      const known = server.channels.map((c) => c.id);
      await editServer(server, (s) => {
        const stored = (s.categories ?? []) as StoredCategory[];
        return { categories: keepHidden(categoriesToSave(next, stored.map((c) => c.id), defaultTouched(before, next)), stored, known) };
      });
      haptics.success();
    } catch (err) {
      haptics.error();
      setOrder(before);
      setError(describeError(err));
    }
  };

  const lift = () => haptics.medium();
  const drop = (at: number, target: number) => {
    void save(moveInFlat(order, at, target));
    // the rows are drawn again in their new places, then let go
    requestAnimationFrame(() => {
      from.set(-1);
      to.set(-1);
      dy.set(0);
    });
  };
  const step = (at: number, by: -1 | 1) => void save(moveInFlat(order, at, clampTarget(at + by, flat.length)));

  const titleOf = (id: string) => (id === "default" ? t`Without category` : (order.find((c) => c.id === id)?.title ?? ""));
  const categoryIndex = (id: string) => order.findIndex((c) => c.id === id);

  return (
    <View testID="channel-order" style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <AText variant="smallLoose" color={palette.muted} style={{ flex: 1 }}>
          {t`Hold a channel, then drag it to its place.`}
        </AText>
        <Button size="sm" label={t`Done`} onPress={onDone} testID="channel-order-done" />
      </View>
      {error ? (
        <AText variant="small" color={palette.danger} accessibilityLiveRegion="polite">
          {error}
        </AText>
      ) : null}
      <View style={{ borderRadius: radius.lg, backgroundColor: palette.field }}>
        {flat.map((row, index) =>
          row.kind === "category" ? (
            <OrderRow key={`c-${row.id}`} index={index} from={from} to={to} dy={dy} reduce={reduce}>
              <View style={{ height: ROW, flexDirection: "row", alignItems: "center", paddingStart: 16, paddingEnd: 4, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: palette.borderSubtle }}>
                <AText variant="smallLoose" weight="semibold" color={palette.muted} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
                  {titleOf(row.id)}
                </AText>
                {row.id !== "default" ? (
                  <>
                    <Tool icon="caret-up" label={t`Move up`} disabled={categoryIndex(row.id) <= 1} onPress={() => void save(stepCategory(order, row.id, -1))} />
                    <Tool icon="caret-down" label={t`Move down`} disabled={categoryIndex(row.id) >= order.length - 1} onPress={() => void save(stepCategory(order, row.id, 1))} />
                  </>
                ) : null}
              </View>
            </OrderRow>
          ) : (
            <ChannelOrderRow
              key={`h-${row.id}`}
              server={server}
              id={row.id}
              index={index}
              count={flat.length}
              from={from}
              to={to}
              dy={dy}
              reduce={reduce}
              onLift={lift}
              onDrop={drop}
              onStep={step}
            />
          ),
        )}
      </View>
    </View>
  );
}

/** A row that makes way while another is dragged past it */
function OrderRow({
  index,
  from,
  to,
  dy,
  reduce,
  children,
}: {
  index: number;
  from: SharedValue<number>;
  to: SharedValue<number>;
  dy: SharedValue<number>;
  reduce: boolean;
  children: React.ReactNode;
}) {
  const { palette } = useTheme();
  // how far this row makes way, eased once each time the drop place changes
  // (not restarted on every frame of the drag), and the lift of the dragged row
  const shift = useSharedValue(0);
  const lifted = useSharedValue(1);
  useAnimatedReaction(
    () => {
      const start = from.get();
      const end = to.get();
      if (start < 0 || index === start) return 0;
      if (start < end && index > start && index <= end) return -ROW;
      if (end < start && index >= end && index < start) return ROW;
      return 0;
    },
    (next, before) => {
      if (next === before) return;
      shift.set(reduce ? next : withTiming(next, { duration: 150 }));
    },
  );
  useAnimatedReaction(
    () => from.get() === index,
    (now, before) => {
      if (now === before) return;
      lifted.set(reduce ? 1 : withSpring(now ? 1.02 : 1, PRESS_SPRING));
    },
  );
  const style = useAnimatedStyle(() => {
    const start = from.get();
    if (start >= 0 && index === start) return { transform: [{ translateY: dy.get() }, { scale: lifted.get() }], zIndex: 10, elevation: 6, shadowOpacity: 0.25 };
    // after a drop the rows are drawn in their new places with no offset at all
    return { transform: [{ translateY: start < 0 ? 0 : shift.get() }, { scale: 1 }], zIndex: 0, elevation: 0, shadowOpacity: 0 };
  });
  return <Animated.View style={[{ backgroundColor: palette.field, borderRadius: radius.md, shadowColor: palette.shadow, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }, style]}>{children}</Animated.View>;
}

function ChannelOrderRow({
  server,
  id,
  index,
  count,
  from,
  to,
  dy,
  reduce,
  onLift,
  onDrop,
  onStep,
}: {
  server: Server;
  id: string;
  index: number;
  count: number;
  from: SharedValue<number>;
  to: SharedValue<number>;
  dy: SharedValue<number>;
  reduce: boolean;
  onLift: () => void;
  onDrop: (at: number, target: number) => void;
  onStep: (at: number, by: -1 | 1) => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const channel = server.channels.find((c) => c.id === id);
  const pan = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    shouldCancelWhenOutside: false,
    onActivate: () => {
      "worklet";
      from.set(index);
      to.set(index);
      dy.set(0);
      scheduleOnRN(onLift);
    },
    onUpdate: (e) => {
      "worklet";
      if (from.get() !== index) return;
      dy.set(e.translationY);
      to.set(Math.min(count - 1, Math.max(1, index + Math.round(e.translationY / ROW))));
    },
    onFinalize: (e) => {
      "worklet";
      if (from.get() !== index) return;
      if (e.canceled) {
        from.set(-1);
        to.set(-1);
        dy.set(0);
        return;
      }
      // the row slides into its exact slot first (the finger may have stopped up to half a row off)
      const target = to.get();
      const slot = (target - index) * ROW;
      dy.set(
        reduce
          ? slot
          : withTiming(slot, { duration: 120 }, (finished) => {
              "worklet";
              if (finished) scheduleOnRN(onDrop, index, target);
            }),
      );
      if (reduce) scheduleOnRN(onDrop, index, target);
    },
  });
  const name = channel?.name ?? "";
  return (
    <OrderRow index={index} from={from} to={to} dy={dy} reduce={reduce}>
      <GestureDetector gesture={pan}>
        <View
          testID={`channel-order-${id}`}
          accessible
          accessibilityLabel={name}
          accessibilityActions={[
            { name: "moveUp", label: t`Move up` },
            { name: "moveDown", label: t`Move down` },
          ]}
          onAccessibilityAction={(event) => onStep(index, event.nativeEvent.actionName === "moveUp" ? -1 : 1)}
          style={{ height: ROW, flexDirection: "row", alignItems: "center", gap: 12, paddingStart: 16, paddingEnd: 12, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}
        >
          {channel ? <Icon name={channelIcon(channel)} size="lg" color={palette.iconNeutral} /> : null}
          <AText autoDir variant="bodyLarge" weight="medium" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </AText>
          <Icon name="dots-six-vertical" size="lg" color={palette.iconMuted} />
        </View>
      </GestureDetector>
    </OrderRow>
  );
}
