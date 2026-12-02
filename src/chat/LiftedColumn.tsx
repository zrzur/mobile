import { type ReactNode, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import Animated, { type SharedValue, useAnimatedReaction, useAnimatedStyle } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

/**
 * The chat column (list and message box), lifted by `lift` while the
 * keyboard or the "+" panel moves (chat/keyboardPin). Each time all of it
 * (`rest`: the whole lift, the box's part too) is back to rest, one small commit (nativeID) records where it is: on Android
 * Reanimated moves it outside React's tree, while taps are placed by React's
 * tree, so the box and the messages must not keep a lifted position there.
 * Only this wrapper renders again; its children are the same elements.
 */
export function LiftedColumn({ lift, rest: total, onLayout, children }: { lift: SharedValue<number>; rest: SharedValue<number>; onLayout?: (e: LayoutChangeEvent) => void; children: ReactNode }) {
  const [rest, setRest] = useState(0);
  // back at rest when nothing is lifted, the column or the box inside it (keyboardPin boxLift)
  useAnimatedReaction(
    () => total.get() === 0,
    (still, before) => {
      if (still && before === false) scheduleOnRN(setRest, (n: number) => n + 1);
    },
  );
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.get() }] }));
  return (
    <Animated.View nativeID={`chat-column-${rest}`} style={[{ flex: 1, minWidth: 0 }, style]} onLayout={onLayout}>
      {children}
    </Animated.View>
  );
}
