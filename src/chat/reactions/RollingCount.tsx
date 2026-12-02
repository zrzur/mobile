import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { type TypeToken, type as typeScale } from "@/theme/tokens";
import type { Weight } from "@/theme/fonts";
import { AText } from "@/ui/kit/Text";
import { useReduceMotion } from "@/ui/kit/motion";

/** How long a digit takes to roll (web design/RollingCount.tsx: 260 ms; the app's small-motion limit is 250) */
const ROLL_MS = 240;

type DigitProps = { char: string; up: boolean; variant: TypeToken; weight: Weight; color: string };

/**
 * One digit: when it changes, the old one leaves upward and the new one
 * comes in from below (counting up), or the other way round (counting
 * down). A digit at rest is plain text: only a rolling one holds animation
 * state, and it goes back to plain text once the roll is over.
 */
function Digit({ char, up, variant, weight, color }: DigitProps) {
  const reduce = useReduceMotion();
  const line = typeScale[variant].line;
  const [shown, setShown] = useState<{ now: string; before?: string; up: boolean }>({ now: char, up });
  if (shown.now !== char) setShown({ now: char, before: reduce ? undefined : shown.now, up });
  const settled = useCallback(() => setShown((s) => (s.before === undefined ? s : { now: s.now, up: s.up })), []);
  const text = (c: string) => (
    <AText variant={variant} weight={weight} color={color} style={{ fontVariant: ["tabular-nums"] }}>
      {c}
    </AText>
  );
  if (shown.before === undefined) return <View style={{ height: line, overflow: "hidden" }}>{text(shown.now)}</View>;
  return <Roll key={`${shown.before}>${shown.now}`} line={line} up={shown.up} before={text(shown.before)} now={text(shown.now)} onDone={settled} />;
}

function Roll({ line, up, before, now, onDone }: { line: number; up: boolean; before: React.ReactNode; now: React.ReactNode; onDone: () => void }) {
  const p = useSharedValue(0);
  const dir = up ? 1 : -1;
  useEffect(() => {
    p.set(
      withTiming(1, { duration: ROLL_MS }, (finished) => {
        "worklet";
        if (finished) scheduleOnRN(onDone);
      }),
    );
  }, [p, onDone]);
  const leaving = useAnimatedStyle(() => ({ opacity: 1 - p.get(), transform: [{ translateY: -dir * line * p.get() }] }));
  const coming = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: dir * line * (1 - p.get()) }] }));
  return (
    <View style={{ height: line, overflow: "hidden" }}>
      <Animated.View style={[{ position: "absolute", top: 0, start: 0, end: 0, alignItems: "center" }, leaving]}>{before}</Animated.View>
      <Animated.View style={coming}>{now}</Animated.View>
    </View>
  );
}

/**
 * A count whose changed digits roll (web design/RollingCount.tsx, tabular).
 * Digits are matched from the end, so 9 → 10 rolls the last one. `id` says
 * whose count it is (a message's reaction): when a recycled list row shows
 * someone else's count, it changes without rolling. Reduce motion: the
 * number just changes. Screen readers read the number.
 */
export function RollingCount({ value, text, id, variant = "small", weight = "semibold", color }: { value: number; text?: string; id?: string; variant?: TypeToken; weight?: Weight; color: string }) {
  const label = text ?? String(value);
  // the previous value picks the roll direction
  const [prev, setPrev] = useState({ value, up: true });
  if (prev.value !== value) setPrev({ value, up: value > prev.value });
  const up = prev.value !== value ? value > prev.value : prev.up;
  const chars = [...label];
  return (
    // a new owner starts fresh digits (no roll from the last owner's count)
    <View key={id} accessible accessibilityLabel={label} style={{ flexDirection: "row", direction: "ltr" }}>
      {chars.map((c, i) => (
        <Digit key={chars.length - i} char={c} up={up} variant={variant} weight={weight} color={color} />
      ))}
    </View>
  );
}
