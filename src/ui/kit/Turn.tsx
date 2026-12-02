import { type ReactNode, useEffect } from "react";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { MOTION_MS, useReduceMotion } from "./motion";

/**
 * Turns its child to `deg` degrees with a short ease (a caret opening a
 * category, a "+" becoming "×"): MOTION_MS.enter; reduce motion: at once.
 * In a recycled list, give it a `key` per item so a new item starts at its
 * own angle instead of turning from the last one's.
 */
export function Turn({ deg, children }: { deg: number; children: ReactNode }) {
  const reduce = useReduceMotion();
  const turn = useSharedValue(deg);
  useEffect(() => {
    turn.set(reduce ? deg : withTiming(deg, { duration: MOTION_MS.enter }));
  }, [deg, reduce, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
