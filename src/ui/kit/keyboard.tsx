/**
 * The keyboard, one way everywhere (owner, 2026-11-23: bottom bars stay above
 * the keyboard; a tap on empty space closes it).
 *
 * - Tap to close: the app root (GestureRoot, also inside every Modal) closes
 *   the keyboard when a tap lands on nothing that handles it. Buttons, rows,
 *   links and fields still get their taps (the deepest responder wins).
 *   <DismissKeyboard> does the same for a part of a screen.
 * - Scroll views: spread `keyboardScrollProps` (interactive drag-to-close on
 *   iOS, close on drag on Android, taps on buttons keep working).
 * - <KeyboardFooter>: a bottom action bar (Back / Continue, Save) that rides
 *   on top of the keyboard, on its own curve (reanimated useAnimatedKeyboard).
 * - <KeyboardSafeScreen>: a whole screen whose content ends above the keyboard
 *   (instead of KeyboardAvoidingView, which measures wrong inside iOS sheet
 *   modals and pads nothing on edge-to-edge Android). Use one of the two per
 *   screen, not both.
 *
 * - Forms: TextFields inside a <FormScope> (every Sheet, SettingsPage and
 *   <KeyboardScrollView> gives one) chain: Return says Next and moves to the
 *   field below, the last one says Done; inside a scroll view the focused
 *   field scrolls into view above the keyboard (and above a save bar).
 *
 * The chat composer keeps its own handling (chat/keyboardPin).
 */
import { createContext, type ReactNode, type RefObject, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  type ScrollViewProps,
  type StyleProp,
  type TextInputInstance,
  useWindowDimensions,
  View,
  type ViewInstance,
  type ViewStyle,
} from "react-native";
import Animated, { type AnimatedKeyboardInfo, type KeyboardState, type SharedValue, useAnimatedKeyboard, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePaneBottom, useScreenBottomInset } from "./screenInsets";
import { bottomInset, distanceBelow, eventKeyboardHeight, footerPadding, keyboardLift, leftoverEnds, mergedKeyboard, revealDelta } from "./keyboardMath";

/** The same options everywhere (the sheet uses them too): Android is edge-to-edge */
export const KEYBOARD_OPTIONS = { isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true } as const;

/** How long the Android fallback takes to follow the keyboard (it hears of it once it is up) */
const FALLBACK_MS = 220;

/**
 * The keyboard's height over the screen bottom (0 when down), for layout on
 * the UI thread. Use this instead of useAnimatedKeyboard directly.
 *
 * iOS (and the web): reanimated's useAnimatedKeyboard, unchanged.
 *
 * Android: reanimated listens for the keyboard on the Activity's window only.
 * A RN <Modal> (every Sheet / SheetModal) is its own Dialog window, and its
 * adjustResize does nothing under edge-to-edge, so inside it reanimated may
 * keep reporting 0 and the sheet stays under the keyboard. A fallback is fed
 * by RN's Keyboard events (keyboardDidShow / keyboardDidHide; Android has no
 * keyboardWillChangeFrame), converted to the same measure (eventKeyboardHeight:
 * the navigation bar inset added back, so the bottom inset is not counted
 * twice) and eased with withTiming, since the event arrives once the keyboard
 * is up. The two are merged (mergedKeyboard): the taller one until reanimated
 * has reported a height once in this component, then reanimated alone, so
 * screens where it works keep its exact curve and close without waiting.
 *
 * NOT VERIFIED ON A DEVICE YET: whether keyboardDidShow fires for a field in
 * a Modal window (RN reads the IME insets of the Activity's root view) has to
 * be checked on a real Android phone (a Sheet with a text field: it must sit
 * on the keyboard, not under it, and go back down when it closes).
 */
export function useKeyboardHeight(): SharedValue<number> {
  const keyboard = useAnimatedKeyboard(KEYBOARD_OPTIONS);
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";
  // the event leaves out the screen's navigation bar (or taskbar), not the pane's
  const nav = useScreenBottomInset(insets.bottom);
  const pane = usePaneBottom();
  // the keyboard may be up already when this mounts (a sheet opened from a field)
  const fallback = useSharedValue(android && keyboardShown() ? eventKeyboardHeight(Keyboard.metrics()?.height ?? 0, nav) : 0);
  const seen = useSharedValue(false);
  useEffect(() => {
    if (!android) return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      fallback.set(withTiming(eventKeyboardHeight(e.endCoordinates.height, nav), { duration: FALLBACK_MS }));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      fallback.set(withTiming(0, { duration: FALLBACK_MS }));
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [android, fallback, nav]);
  useAnimatedReaction(
    () => keyboard.height.get() > 0,
    (up) => {
      if (up && !seen.get()) seen.set(true);
    },
  );
  // a height reanimated keeps after the keyboard went down counts as none (the event's then: 0)
  const stale = useLeftoverHeight(keyboard);
  // over the pane's bottom (the tablet's page pane ends above the screen's)
  return useDerivedValue(() => {
    const animated = stale.get() >= 0 ? 0 : keyboard.height.get();
    return Math.max(0, (android ? mergedKeyboard(animated, fallback.get(), seen.get() && stale.get() < 0) : animated) - pane);
  });
}

/**
 * The chat's keyboard reader: reanimated's, with a height left over from the
 * screen before ignored. On Android a chat opened after the keyboard was put
 * away on another screen could start with that screen's height: the message
 * box floated over an empty space until the keyboard was opened and closed
 * again (seen 2026-12-02). A height the keyboard says is shown counts at once;
 * one that is there while the keyboard is down counts again from the first
 * change (or the keyboard coming up).
 */
export function useChatKeyboard(): { height: SharedValue<number>; state: SharedValue<KeyboardState> } {
  const keyboard = useAnimatedKeyboard(KEYBOARD_OPTIONS);
  const stale = useLeftoverHeight(keyboard);
  // over the pane's bottom (the tablet's page pane ends above the screen's)
  const pane = usePaneBottom();
  const height = useDerivedValue(() => (stale.get() >= 0 ? 0 : Math.max(0, keyboard.height.get() - pane)));
  return { height, state: keyboard.state };
}

/**
 * A height reanimated keeps while the keyboard is down (-1: none). Android
 * says the keyboard went down (keyboardDidHide), but reanimated may keep its
 * last height: the chat's box (owner 2026-12-02) and a sheet put away its
 * keyboard with the phone's Back button (the poll sheet stayed up over an
 * empty space, owner 2026-12-03) floated where the keyboard had been. That
 * height counts as 0 until it changes or the keyboard comes up again.
 */
function useLeftoverHeight(keyboard: AnimatedKeyboardInfo): SharedValue<number> {
  const stale = useSharedValue(-1);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const now = keyboard.height.get();
    if (now > 0 && !keyboardShown()) stale.set(now);
    const show = Keyboard.addListener("keyboardDidShow", () => stale.set(-1));
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      const h = keyboard.height.get();
      if (h > 0) stale.set(h);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [keyboard, stale]);
  useAnimatedReaction(
    () => ({ h: keyboard.height.get(), s: keyboard.state.get() }),
    (now, before) => {
      if (before && stale.get() >= 0 && leftoverEnds(before, now)) stale.set(-1);
    },
  );
  return stale;
}

/** iPad: sheet cards (pageSheet / formSheet) may end above the screen bottom */
const MEASURE_CARD = Platform.OS === "ios" && Platform.isPad;

/**
 * How far a container ends above the screen bottom, for an iPad sheet card
 * that does not reach it (the keyboard is measured from the screen bottom, so
 * the whole keyboard height would leave a gap over it). Measured in the window
 * on layout and when the keyboard comes and goes (UIKit may move a form sheet
 * up itself). Phones and Android measure nothing: `below` stays 0, so
 * bottomInset(inset, 0) is the inset alone, as before.
 */
function useDistanceBelow() {
  const ref = useRef<ViewInstance | null>(null);
  const below = useSharedValue(0);
  const { height } = useWindowDimensions();
  const measure = useCallback(() => {
    if (!MEASURE_CARD) return;
    ref.current?.measureInWindow((_x, y, _w, h) => below.set(distanceBelow(y, h, height)));
  }, [below, height]);
  useEffect(() => {
    if (!MEASURE_CARD) return;
    measure();
    const subs = (["keyboardWillShow", "keyboardDidShow", "keyboardDidHide"] as const).map((name) => Keyboard.addListener(name, measure));
    return () => subs.forEach((s) => s.remove());
  }, [measure]);
  return { ref, below, onLayout: MEASURE_CARD ? measure : undefined };
}

/** Scroll view props: drag closes the keyboard, taps on controls still land */
export const keyboardScrollProps = {
  keyboardDismissMode: Platform.OS === "ios" ? ("interactive" as const) : ("on-drag" as const),
  keyboardShouldPersistTaps: "handled" as const,
};

/** Whether the keyboard is up (false on the web, which has no such API) */
export function keyboardShown(): boolean {
  if (Platform.OS === "web") return false;
  return typeof Keyboard.isVisible === "function" ? Keyboard.isVisible() : false;
}

/**
 * Responder props that close the keyboard on a tap nothing else handled.
 * Claims the touch only while the keyboard is up, so nothing changes otherwise.
 */
export const dismissKeyboardResponder = {
  onStartShouldSetResponder: () => keyboardShown(),
  onResponderRelease: () => Keyboard.dismiss(),
} as const;

/** A view whose empty space closes the keyboard when tapped */
export function DismissKeyboard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flex: 1 }, style]} {...dismissKeyboardResponder}>
      {children}
    </View>
  );
}

/**
 * A bottom action bar that stays visible above the keyboard. Put it last in a
 * column that reaches the screen bottom; the content above (flex: 1) gets
 * shorter. It pads itself for the home indicator when the keyboard is down.
 */
export function KeyboardFooter({
  children,
  style,
  gap = 12,
  inset = 0,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** bottom padding under the bar's content */
  gap?: number;
  /** the container already ends this far above the screen bottom (SafeAreaView with the bottom edge: insets.bottom) */
  inset?: number;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { ref, below, onLayout } = useDistanceBelow();
  const safe = insets.bottom;
  const pad = useAnimatedStyle(() => ({ paddingBottom: footerPadding(keyboard.get(), safe, bottomInset(inset, below.get()), gap) }));
  return (
    // its bottom is the column's bottom (the padding grows upwards), so it is the one measured
    <Animated.View ref={ref} onLayout={onLayout} testID={testID} style={[style, pad]}>
      {children}
    </Animated.View>
  );
}

/**
 * A screen whose content ends above the keyboard. Absolutely placed bars
 * inside (the settings save bar) ride up with it. A tap on empty space closes
 * the keyboard. Also for part of a screen: wrap a list (flex: 1) that reaches
 * the bottom, so its end and empty state are not under the keyboard.
 * On an iPad sheet card only the keyboard's part over the card counts.
 */
export function KeyboardSafeScreen({ children, inset = 0, style }: { children: ReactNode; inset?: number; style?: StyleProp<ViewStyle> }) {
  const keyboard = useKeyboardHeight();
  const { ref, below, onLayout } = useDistanceBelow();
  const lift = useAnimatedStyle(() => ({ paddingBottom: keyboardLift(keyboard.get(), bottomInset(inset, below.get())) }));
  return (
    // measured from its outer frame, which the padding does not move
    <Animated.View ref={ref} onLayout={onLayout} style={[{ flex: 1 }, lift]}>
      {/* the inner view shrinks, so absolute children (bottom: 16) move up with it */}
      <View style={[{ flex: 1 }, style]} {...dismissKeyboardResponder}>
        <FormScope>{children}</FormScope>
      </View>
    </Animated.View>
  );
}

// ----- forms: Return moves to the next field; the focused field stays in view -----

type FieldRef = RefObject<TextInputInstance | null>;

type FormScopeValue = {
  /** a field joins the form while mounted; returns the leave function */
  register: (field: FieldRef) => () => void;
  /** whether another field follows this one (in the order they appeared) */
  hasNext: (field: FieldRef) => boolean;
  /** focus the field below this one on screen; false when there is none */
  next: (field: FieldRef) => Promise<boolean>;
  /** scroll the field into view above the keyboard (inside a scroll view) */
  reveal?: (field: FieldRef) => void;
  /** changes when fields join or leave, so `hasNext` is read again */
  version: number;
};

const FormContext = createContext<FormScopeValue | null>(null);

/** The form a field is in (null outside every FormScope: the field then behaves on its own) */
export function useFormScope(): FormScopeValue | null {
  return useContext(FormContext);
}

type Box = { x: number; y: number; width: number; height: number };
type Measurable = { measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void };

function windowBox(node: unknown): Promise<Box | null> {
  return new Promise((resolve) => {
    const m = (node as Measurable | null)?.measureInWindow;
    if (!m) return resolve(null);
    try {
      m.call(node, (x, y, width, height) => resolve({ x, y, width, height }));
    } catch {
      resolve(null);
    }
  });
}

/**
 * A form: the TextFields inside chain (Return goes to the next one). Nested
 * scopes take their own fields; `reveal` comes from a scroll view (or is
 * taken from the scope around).
 */
export function FormScope({ children, reveal }: { children: ReactNode; reveal?: (field: FieldRef) => void }) {
  const outer = useContext(FormContext);
  const fields = useRef<FieldRef[]>([]);
  const [version, setVersion] = useState(0);
  const register = useCallback((field: FieldRef) => {
    fields.current = [...fields.current, field];
    setVersion((v) => v + 1);
    return () => {
      fields.current = fields.current.filter((f) => f !== field);
      setVersion((v) => v + 1);
    };
  }, []);
  const hasNext = useCallback((field: FieldRef) => {
    const list = fields.current;
    const i = list.indexOf(field);
    return i >= 0 && list.slice(i + 1).some((f) => !!f.current);
  }, []);
  const next = useCallback(async (field: FieldRef) => {
    // by place on screen (a field shown later may sit above the last one)
    const boxes = await Promise.all(fields.current.map(async (f) => ({ f, box: await windowBox(f.current) })));
    // a field out of sight (zero size: a collapsed section) is skipped
    const usable = boxes.filter((b) => b.box && (b.f === field || b.box.height > 0));
    usable.sort((a, b) => a.box!.y - b.box!.y || (Platform.OS === "web" ? 0 : a.box!.x - b.box!.x));
    const i = usable.findIndex((b) => b.f === field);
    const target = i >= 0 ? usable[i + 1]?.f.current : undefined;
    if (!target) return false;
    target.focus();
    return true;
  }, []);
  const outerReveal = outer?.reveal;
  const value = useMemo(() => ({ register, hasNext, next, reveal: reveal ?? outerReveal, version }), [register, hasNext, next, reveal, outerReveal, version]);
  return <FormContext.Provider value={value}>{children}</FormContext.Provider>;
}

/**
 * What a scroll view needs to keep the focused field in view: its ref, its
 * onScroll, and the reveal function for its FormScope. `margin`: room kept
 * under the field (a save bar over the bottom of the page).
 */
export function useRevealInScroll(margin = 24) {
  const scroll = useRef<ScrollViewInstance | null>(null);
  const offset = useRef(0);
  const run = useCallback(
    async (field: FieldRef) => {
      const view = scroll.current;
      if (!view || !field.current) return;
      const [frame, box] = await Promise.all([windowBox(view), windowBox(field.current)]);
      if (!frame || !box) return;
      const metrics = Keyboard.isVisible() ? Keyboard.metrics() : undefined;
      const delta = revealDelta(frame, box, metrics?.screenY, margin);
      if (Math.abs(delta) > 1) view.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
    },
    [margin],
  );
  const reveal = useCallback(
    (field: FieldRef) => {
      if (Platform.OS === "web") return;
      if (Keyboard.isVisible()) {
        // the keyboard is up already (moving from field to field): after this frame's layout
        setTimeout(() => void run(field), 60);
        return;
      }
      // the keyboard is coming: once it is up and the screen has made room for it
      const sub = Keyboard.addListener("keyboardDidShow", () => {
        sub.remove();
        clearTimeout(timer);
        // Android: a sheet in a Modal may still be easing up on the fallback (useKeyboardHeight)
        setTimeout(() => void run(field), Platform.OS === "android" ? FALLBACK_MS + 30 : 30);
      });
      const timer = setTimeout(() => sub.remove(), 1500);
    },
    [run],
  );
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);
  return { scroll, onScroll, reveal };
}

/**
 * A ScrollView for forms: drag closes the keyboard (interactive on iOS),
 * taps on controls still land, Return moves through its fields, and the
 * focused field scrolls into view above the keyboard.
 */
export function KeyboardScrollView({ children, revealMargin, onScroll, scrollEventThrottle, ...props }: ScrollViewProps & { children: ReactNode; revealMargin?: number }) {
  const { scroll, onScroll: track, reveal } = useRevealInScroll(revealMargin);
  return (
    <ScrollView
      ref={scroll}
      {...keyboardScrollProps}
      {...props}
      scrollEventThrottle={scrollEventThrottle ?? 32}
      onScroll={(e) => {
        track(e);
        onScroll?.(e);
      }}
    >
      <FormScope reveal={reveal}>{children}</FormScope>
    </ScrollView>
  );
}

/** Joins a field to its form; gives the Return key and what it does (see TextField) */
export function useFormField(field: FieldRef, chained: boolean) {
  const scope = useFormScope();
  const register = scope?.register;
  useEffect(() => register?.(field), [register, field]);
  const more = !!scope && chained && scope.hasNext(field);
  return {
    scope,
    returnKeyType: more ? ("next" as const) : undefined,
    // Next keeps the keyboard up while the focus moves; Done closes it
    submitBehavior: more ? ("submit" as const) : undefined,
    onSubmit: more
      ? () => {
          void scope!.next(field).then((moved) => {
            if (!moved) Keyboard.dismiss();
          });
        }
      : undefined,
  };
}
