import { type RefObject, useEffect, useMemo, useRef } from "react";
import { Keyboard, Platform } from "react-native";
import { measure, type SharedValue, scrollTo, useAnimatedKeyboard, useAnimatedReaction, useAnimatedRef, useSharedValue } from "react-native-reanimated";

import { KEYBOARD_OPTIONS } from "@/ui/kit/keyboard";
import { composerSpace, pinnedOffset } from "@/ui/kit/keyboardMath";

/** Something with `scrollToEnd` (a FlashList or ScrollView ref) */
type Scrollable = { scrollToEnd: (options?: { animated?: boolean }) => void } | null;

/** The keyboard event to follow: iOS announces the keyboard before it moves, Android only after */
export function keyboardShowEvent(os: string): "keyboardWillShow" | "keyboardDidShow" {
  return os === "ios" ? "keyboardWillShow" : "keyboardDidShow";
}

/** How dragging a chat list lowers the keyboard (iMessage / WhatsApp behaviour) */
export const chatKeyboardDismissMode: "interactive" | "on-drag" = Platform.OS === "ios" ? "interactive" : "on-drag";

/**
 * Keeps a chat list on its newest message when the keyboard opens (after
 * the keyboard event, so a step behind the keyboard). The chat screens use
 * useChatPin, which follows the keyboard frame by frame; this stays for
 * lists without a composer of their own.
 */
export function useKeepBottomOnKeyboard(list: { current: Scrollable }, pinned: boolean) {
  const pinnedRef = useRef(pinned);
  useEffect(() => {
    pinnedRef.current = pinned;
  });
  useEffect(() => {
    const sub = Keyboard.addListener(keyboardShowEvent(Platform.OS), () => {
      if (!pinnedRef.current) return;
      // after the layout change the keyboard caused (on Android the
      // keyboard-avoiding view adds its padding on the same event)
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), Platform.OS === "ios" ? 0 : 80);
    });
    return () => sub.remove();
  }, [list]);
}

/** What a chat screen shares with its message box so the list follows the space under the box */
export type ChatPin = {
  /** the height the box keeps for the "+" panel (or for a sheet over the keyboard's place) */
  panel: SharedValue<number>;
  /** call once the list is laid out (its scroll view is known then) */
  attach: () => void;
  /** the reader is at the newest message (the list follows the keyboard only then) */
  setPinned: (pinned: boolean) => void;
  onContentSizeChange: (width: number, height: number) => void;
  /** the list's own height (its onLayout) */
  onListHeight: (height: number) => void;
  onScrollBeginDrag: () => void;
  onScrollEndDrag: () => void;
  /**
   * Puts the list at its true end with a real scroll. FlashList's start
   * from the bottom counts its window from the newest row's top (its
   * initial scroll index), not from where the scroll view really stopped,
   * so on a first paint the rows above stayed blank until the reader
   * scrolled once (web preview; a slow phone the same). A scroll event
   * moves its window to the true offset. Only while the reader is at the end.
   */
  /** true when it moved the list to its end */
  settleAtEnd: () => boolean;
};

type EndScrollable = {
  scrollToOffset: (p: { offset: number; animated?: boolean }) => void;
  scrollToEnd: (p?: { animated?: boolean }) => void;
};

/**
 * Keeps a chat list on its newest message, frame by frame, while the space
 * under the message box changes (the keyboard opening or closing, the "+"
 * panel, a sheet holding the keyboard's place): on the UI thread, in the
 * same frame the box moves, the list scrolls by as much as it shrinks or
 * grows, so nothing jumps. Not while the reader drags the list (the
 * interactive keyboard close follows the finger), and not when the reader
 * is reading older messages. `safe` is the bottom inset the screen already
 * leaves (SafeAreaView with the bottom edge). The box itself growing is
 * handled by the list's onLayout (a frame later).
 */
export function useChatPin(list: RefObject<unknown>, safe: number): ChatPin {
  const keyboard = useAnimatedKeyboard(KEYBOARD_OPTIONS);
  const panel = useSharedValue(0);
  const pinned = useSharedValue(true);
  const dragging = useSharedValue(false);
  const content = useSharedValue(0);
  const scrollRef = useAnimatedRef();
  const attached = useRef(false);
  const sizes = useRef({ content: 0, list: 0 });
  const native = Platform.OS !== "web";

  useAnimatedReaction(
    () => composerSpace(keyboard.height.get(), panel.get(), safe),
    (now, before) => {
      if (!native || before === null || now === before) return;
      if (!pinned.get() || dragging.get() || content.get() <= 0) return;
      // the list as last laid out, with the space it had then
      const box = measure(scrollRef);
      if (!box || box.height <= 0) return;
      scrollTo(scrollRef, 0, pinnedOffset(content.get(), box.height, before, now), false);
    },
    [safe, native],
  );

  return useMemo(
    () => ({
      panel,
      attach: () => {
        if (attached.current || !native || !list.current) return;
        try {
          // a FlashList ref: reanimated finds its scroll view (getNativeScrollRef)
          (scrollRef as unknown as (ref: unknown) => void)(list.current);
          attached.current = true;
        } catch {
          // not laid out yet; the next layout tries again
        }
      },
      setPinned: (value: boolean) => {
        if (pinned.get() !== value) pinned.set(value);
      },
      onContentSizeChange: (_w: number, h: number) => {
        sizes.current.content = h;
        content.set(h);
      },
      onListHeight: (h: number) => {
        sizes.current.list = h;
      },
      settleAtEnd: () => {
        const l = list.current as EndScrollable | null;
        if (!l || !pinned.get()) return false;
        const end = Math.max(0, sizes.current.content - sizes.current.list);
        // shorter than the screen: it is at its end already
        if (end <= 0 || !sizes.current.list) return !!sizes.current.list;
        // one pixel short, then the end: two real offsets, so the list hears a scroll
        l.scrollToOffset({ offset: end - 1, animated: false });
        requestAnimationFrame(() => (list.current as EndScrollable | null)?.scrollToEnd({ animated: false }));
        return true;
      },
      onScrollBeginDrag: () => dragging.set(true),
      onScrollEndDrag: () => dragging.set(false),
    }),
    [panel, native, list, scrollRef, pinned, content, dragging],
  );
}
