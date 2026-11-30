import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { type TypeToken, type as typeScale } from "@/theme/tokens";
import type { Weight } from "@/theme/fonts";
import { AText } from "@/ui/kit/Text";
import { useReduceMotion } from "@/ui/kit/motion";

/** How long a digit takes to roll (web design/RollingCount.tsx) */
const ROLL_MS = 260;

/**
 * One digit: when it changes, the old one leaves upward and the new one
 * comes in from below (counting up), or the other way round (counting down).
 */
function Digit({ char, up, variant, weight, color }: { char: string; up: boolean; variant: TypeToken; weight: Weight; color: string }) {
  const reduce = useReduceMotion();
  const line = typeScale[variant].line;
  const [shown, setShown] = useState<{ now: string; before?: string; up: boolean }>({ now: char, up });
  if (shown.now !== char) setShown({ now: char, before: reduce ? undefined : shown.now, up });
  const p = useSharedValue(1);
  const dir = useSharedValue(1);
  useEffect(() => {
    if (shown.before === undefined) return;
    dir.set(shown.up ? 1 : -1);
    p.set(0);
    p.set(withTiming(1, { duration: ROLL_MS }));
  }, [shown, p, dir]);
  const leaving = useAnimatedStyle(() => ({ opacity: 1 - p.get(), transform: [{ translateY: -dir.get() * line * p.get() }] }));
  const coming = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: dir.get() * line * (1 - p.get()) }] }));
  return (
    <View style={{ height: line, overflow: "hidden" }}>
      {shown.before !== undefined ? (
        <Animated.View style={[{ position: "absolute", top: 0, start: 0, end: 0, alignItems: "center" }, leaving]}>
          <AText variant={variant} weight={weight} color={color} style={{ fontVariant: ["tabular-nums"] }}>
            {shown.before}
          </AText>
        </Animated.View>
      ) : null}
      <Animated.View style={coming}>
        <AText variant={variant} weight={weight} color={color} style={{ fontVariant: ["tabular-nums"] }}>
          {shown.now}
        </AText>
      </Animated.View>
    </View>
  );
}

/**
 * A count whose changed digits roll (web design/RollingCount.tsx: 260 ms,
 * tabular). Digits are matched from the end, so 9 → 10 rolls the last one.
 * Reduce motion: the number just changes. Screen readers read the number.
 */
export function RollingCount({ value, text, variant = "small", weight = "semibold", color }: { value: number; text?: string; variant?: TypeToken; weight?: Weight; color: string }) {
  const label = text ?? String(value);
  // the previous value picks the roll direction
  const [prev, setPrev] = useState({ value, up: true });
  if (prev.value !== value) setPrev({ value, up: value > prev.value });
  const up = prev.value !== value ? value > prev.value : prev.up;
  const chars = [...label];
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: "row", direction: "ltr" }}>
      {chars.map((c, i) => (
        <Digit key={chars.length - i} char={c} up={up} variant={variant} weight={weight} color={color} />
      ))}
    </View>
  );
}
