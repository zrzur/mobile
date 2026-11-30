import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";

import { radius } from "@/theme/tokens";
import { useReduceMotion } from "@/ui/kit/motion";

/** One flight of a bird (web zFlock: up 3 px at 35 %, down by 70 %, 1.1 s) */
const FLIGHT_MS = 1100;

function Bird({ color, delay, moving, lead }: { color: string; delay: number; moving: boolean; lead?: boolean }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (!moving) {
      y.set(0);
      return;
    }
    const ease = Easing.inOut(Easing.ease);
    y.set(
      withDelay(
        delay,
        withRepeat(withSequence(withTiming(-3, { duration: FLIGHT_MS * 0.35, easing: ease }), withTiming(0, { duration: FLIGHT_MS * 0.35, easing: ease }), withTiming(0, { duration: FLIGHT_MS * 0.3 })), -1),
      ),
    );
  }, [moving, delay, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return <Animated.View style={[{ width: 3, height: 3, borderRadius: radius.bar, backgroundColor: color, marginBottom: lead ? 3 : 0 }, style]} />;
}

/**
 * Three birds in a shallow V, the small mark of the flock (web
 * design/FlockDots.tsx): beside "New" where the reader left off, and rising
 * and falling while someone types (`moving`). Reduce motion: they hold still.
 */
export function FlockDots({ color, moving = false }: { color: string; moving?: boolean }) {
  const reduce = useReduceMotion();
  const fly = moving && !reduce;
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 6 }}>
      <Bird color={color} delay={0} moving={fly} />
      <Bird color={color} delay={140} moving={fly} lead />
      <Bird color={color} delay={280} moving={fly} />
    </View>
  );
}
