import { createContext, useContext } from "react";
import type { SharedValue } from "react-native-reanimated";

/**
 * Whether the call screen's content (the grid of people, the hero card) is
 * scrolled to its top. The drag down to minimise only starts then: while
 * the list is scrolled, a finger going down scrolls it back up instead.
 * Lists report it with `atTopOnScroll`.
 */
export const CallPullable = createContext<SharedValue<boolean> | undefined>(undefined);

/** An onScroll that tells the call screen whether this list is at its top */
export function useAtTopOnScroll() {
  const pullable = useContext(CallPullable);
  return pullable ? (e: { nativeEvent: { contentOffset: { y: number } } }) => pullable.set(e.nativeEvent.contentOffset.y <= 1) : undefined;
}
