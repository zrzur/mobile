/**
 * A pointer resting over something (iPadOS trackpad or mouse): the web's
 * :hover. React Native's own onHoverIn/onHoverOut stay silent on iOS unless
 * W3C pointer events are switched on natively, so the hover comes from
 * Gesture Handler's hover gesture (UIHoverGestureRecognizer). It only sees
 * the pointer, never a finger, and it never takes a touch from the
 * Pressable under it. Phones get the child as it is (no detector per row).
 */
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { GestureDetector, useHoverGesture } from "react-native-gesture-handler";
import { type SharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

/** Whether this device has a pointer that can hover (an iPad; fixed for the app's life) */
export const CAN_HOVER = Platform.OS === "ios" && Platform.isPad;

type HoverProps = {
  children: ReactElement;
  /** eased to 1 while hovered, 0 after (a layer's opacity) */
  value?: SharedValue<number>;
  /** told when the pointer comes and goes (for styles that depend on it) */
  onChange?: (hovered: boolean) => void;
};

export function Hover(props: HoverProps) {
  if (!CAN_HOVER) return props.children;
  return <HoverDetector {...props} />;
}

function HoverDetector({ children, value, onChange }: HoverProps) {
  const gesture = useHoverGesture({
    // the hover sits beside the press: neither cancels the other
    cancelsJSResponder: false,
    cancelsTouchesInView: false,
    onBegin: () => {
      "worklet";
      value?.set(withTiming(1, { duration: 90 }));
      if (onChange) scheduleOnRN(onChange, true);
    },
    onFinalize: () => {
      "worklet";
      value?.set(withTiming(0, { duration: 200 }));
      if (onChange) scheduleOnRN(onChange, false);
    },
  });
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}
