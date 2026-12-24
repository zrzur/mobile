/**
 * Sheet v2 and SheetModal: the bottom sheets and bottom dialogs.
 *
 * Sheet (same props as the old one in ui/app/parts.tsx, plus optional
 * detents): web look (scrim, 20 px top corners, frame background, grabber,
 * 16 px padded scroll body with 12 px gaps) with iPhone behaviour:
 * - springs in, eases out; the backdrop fades with the sheet's position;
 * - drag down anywhere on it (or on the content once it is scrolled to the
 *   top) follows the finger; above the top it rubber-bands; letting go
 *   flings or snaps to the nearest detent (a tick on each snap) or
 *   dismisses (a soft tap);
 * - `detents` (fractions of the height, e.g. [0.5, 1]) give a resizable
 *   sheet; without them it is as tall as its content, at most 78 %;
 * - rides up with the keyboard on its curve, and gets shorter so its top stays
 *   on screen; the focused field scrolls into view and Return moves to the
 *   next field (kit/keyboard FormScope); never under the home indicator;
 * - closes on a scrim tap, Android Back and the VoiceOver escape gesture;
 * - hides while its screen is not in front (`visible && focused`): a page
 *   that lost focus cannot re-render its own state, so a sheet left open
 *   there would stay over the next page;
 * - reduce motion: fades instead of sliding.
 * - Appearance → Animations (the editor, kit/useMotion): while it is in
 *   effect, the sheet plays its part's opening and closing (Popouts for
 *   sheets, Dialogs for dialogs; `motionArea`) and the scrim the Dialog
 *   background's; "Slide from below" is the sheet's own slide from the
 *   bottom edge. Dragging works the same.
 * - wide screens (iPad, ui/app/useWide): a centred card, as the web's
 *   dialogs on a tablet or desktop (Dialog.tsx: 440 px, 14 px corners, a
 *   border and the popover shadow, at most 640-ish tall), rising a little
 *   and fading in; a menu opened by a long press a moment ago (kit/anchor)
 *   opens at the finger instead, as the web's context menus, without the
 *   dimming. Neither drags: a tap outside closes them.
 *
 * SheetModal is the frame without the scroll body, used by ConfirmDialog
 * and other bottom dialogs so they move and dismiss the same way.
 * Both put a GestureRoot inside the Modal (its own native root on iOS).
 */
import { useLingui } from "@lingui/react/macro";
import { useIsFocused } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";

import { isWide } from "@/ui/app/useWide";
import { type PanGesture, ScrollView as GHScrollView, GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/theme/ThemeProvider";

import { placeMenu, takeAnchor } from "./anchor";
import { isRTL } from "./direction";
import { GestureRoot } from "./GestureRoot";
import { haptics } from "./haptics";
import { FormScope, keyboardScrollProps, useKeyboardHeight, useRevealInScroll } from "./keyboard";
import { FADE_MS, flingDuration, SHEET_SPRING, useReduceMotion } from "./motion";
import { type Pose, hiddenPose, poseAt, resolveMotion, SHOWN } from "./motionPresets";
import { timingOf, useAreaMotion } from "./useMotion";
import { detentOffsets, dragPosition, pickSnap } from "./sheetMath";
import { radius } from "@/theme/tokens";

const ORIENTATIONS = ["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"] as const;
/** Without detents a sheet is as tall as its content, at most this share of the screen */
const MAX_SHARE = 0.78;
/** Wide screens: the card's width (web Dialog md) and the menu's (web ContextMenu, as wide as a sidebar row) */
const CARD_WIDTH = 440;
const MENU_WIDTH = 320;
/** Wide screens: how far the card rises as it fades in */
const CARD_RISE = 16;

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
  /** resizable sheet: heights as fractions of the screen (e.g. [0.5, 1]) */
  detents?: number[];
  /** index into the sorted detents (tallest first) to open at; default the smallest */
  initialDetent?: number;
  onDetentChange?: (index: number) => void;
  /** false: neither a drag nor a scrim tap dismisses it (a draft would be lost) */
  dismissible?: boolean;
  /** content-sized sheets stop at this share of the screen (default 0.78) */
  maxShare?: number;
  /** wide screens: the centred card's width (default 440, the web's dialog) */
  tabletWidth?: number;
  /** the animation editor's part (default: dialogs for alerts and plain dialogs, popouts for sheets) */
  motionArea?: "popouts" | "modals";
};

/** Keeps the Modal mounted through the exit animation */
function usePresence(visible: boolean) {
  const focused = useIsFocused();
  const open = visible && focused;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  return { open, mounted, gone: () => setMounted(false) };
}

export function SheetModal({
  visible,
  onClose,
  children,
  testID,
  detents,
  initialDetent,
  onDetentChange,
  dismissible = true,
  scroll,
  grabber,
  handleOnly,
  maxShare,
  panelStyle,
  role,
  tabletWidth,
  motionArea,
}: SheetProps & {
  /** draw the grabber and the padded scroll body (Sheet) */
  scroll?: boolean;
  /** draw the grabber over custom content */
  grabber?: boolean;
  /**
   * only the top 28 px (the grabber area) drags the sheet: for custom content
   * that scrolls itself (an emoji grid, a form in its own ScrollView), whose
   * scrolling a whole-sheet drag would steal
   */
  handleOnly?: boolean;
  panelStyle?: StyleProp<ViewStyle>;
  role?: "alert";
}) {
  const { open, mounted, gone } = usePresence(visible);
  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={[...ORIENTATIONS]}>
      <GestureRoot>
        <SheetBody
          open={open}
          onGone={gone}
          onClose={onClose}
          testID={testID}
          detents={detents}
          initialDetent={initialDetent}
          onDetentChange={onDetentChange}
          dismissible={dismissible}
          scroll={scroll}
          grabber={grabber}
          handleOnly={handleOnly}
          maxShare={maxShare}
          panelStyle={panelStyle}
          role={role}
          tabletWidth={tabletWidth}
          motionArea={motionArea ?? (role === "alert" || (!scroll && !grabber && !handleOnly) ? "modals" : "popouts")}
        >
          {children}
        </SheetBody>
      </GestureRoot>
    </Modal>
  );
}

function SheetBody({
  open,
  onGone,
  onClose,
  children,
  testID,
  detents,
  initialDetent,
  onDetentChange,
  dismissible,
  scroll,
  grabber,
  handleOnly,
  maxShare = MAX_SHARE,
  panelStyle,
  role,
  tabletWidth = CARD_WIDTH,
  motionArea = "popouts",
}: Omit<SheetProps, "visible"> & { open: boolean; onGone: () => void; scroll?: boolean; grabber?: boolean; handleOnly?: boolean; panelStyle?: StyleProp<ViewStyle>; role?: "alert" }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  // wide screens: a centred card, not a sheet across a 1024 px screen (follows the window: Split View, rotation)
  const tablet = isWide(windowWidth, windowHeight);
  // a menu opened by a long press just now opens at the finger (taken once, as it opens)
  const [anchor] = useState(takeAnchor);
  const popover = tablet && !!anchor && !detents?.length;
  const reduce = useReduceMotion();
  // the animation editor's settings, while it is in effect (else the sheet's own motion below)
  const edited = useAreaMotion(motionArea);
  const editedDim = useAreaMotion("backdrop");
  const available = Math.max(200, windowHeight - insets.top - 8);
  // web Dialog: never the whole height of a tall screen
  const cardMax = Math.max(240, Math.min(windowHeight - insets.top - insets.bottom - 64, 680));
  const points = !tablet && detents?.length ? detentOffsets(detents, available) : [0];
  const tallestDetent = detents?.length ? Math.max(...detents.map((d) => Math.min(1, d))) : undefined;
  const panelHeight = tallestDetent === undefined ? undefined : tablet ? Math.round(Math.max(0.6, tallestDetent) * cardMax) : Math.round(tallestDetent * available);
  const [measured, setMeasured] = useState(0);
  const closed = tablet ? (popover ? CARD_RISE / 2 : CARD_RISE) : (measured || windowHeight) + 24;
  const startIndex = Math.min(points.length - 1, Math.max(0, initialDetent ?? points.length - 1));

  const y = useSharedValue(tablet ? closed : windowHeight);
  const fade = useSharedValue(reduce ? 0 : 1);
  const index = useSharedValue(startIndex);
  const start = useSharedValue(0);
  const base = useSharedValue(0);
  const scrollY = useSharedValue(0);
  // editor: the style's pose (0 hidden → 1 shown), the slide from the bottom edge, the scrim's own fade
  const pose = useSharedValue(1);
  const hidden = useSharedValue<Pose>(SHOWN);
  const slide = useSharedValue(0);
  const dim = useSharedValue(1);
  // Android: also hears the keyboard inside this Modal's own window (see useKeyboardHeight; needs a device check)
  const keyboard = useKeyboardHeight();
  const { scroll: revealScroll, onScroll: revealOnScroll, reveal: revealField } = useRevealInScroll();
  // Android with Reanimated's synchronous UI props draws the slide outside React's tree, while
  // touches are placed by React's tree: once the opening spring lands, one small commit
  // (nativeID below) records where the panel really is, so its first taps land
  const [landed, setLanded] = useState(false);
  const arrived = () => setLanded(true);

  // in and out
  useEffect(() => {
    if (!measured) return;
    if (edited) {
      const phase = open ? "enter" : "exit";
      const motion = resolveMotion(edited, phase);
      const scrim = editedDim ? resolveMotion(editedDim, phase) : undefined;
      // a phone sheet's "slide from below" is its own slide from the bottom edge
      const fromEdge = !tablet && motion?.style === "slide" && motion.direction === "up";
      const away = (measured || windowHeight) + 24;
      if (open) {
        y.set(points[index.get()] ?? 0);
        if (!motion) pose.set(1);
        else if (fromEdge) {
          pose.set(1);
          slide.set(away);
          slide.set(withTiming(0, timingOf(motion)));
        } else {
          slide.set(0);
          hidden.set(hiddenPose(motion.style, motion.direction, isRTL()));
          pose.set(0);
          pose.set(withTiming(1, timingOf(motion)));
        }
        if (scrim) {
          dim.set(0);
          dim.set(withTiming(1, timingOf(scrim)));
        } else dim.set(1);
        return;
      }
      if (motion && fromEdge) slide.set(withTiming(away, timingOf(motion)));
      else if (motion) {
        hidden.set(hiddenPose(motion.style, motion.direction, isRTL()));
        pose.set(withTiming(0, timingOf(motion)));
      }
      if (scrim) dim.set(withTiming(0, timingOf(scrim)));
      const timer = setTimeout(() => onGone(), Math.max(motion?.duration ?? 0, scrim?.duration ?? 0) + 40);
      return () => clearTimeout(timer);
    }
    if (open) {
      const target = points[index.get()] ?? 0;
      if (reduce) {
        y.set(target);
        fade.set(withTiming(1, { duration: FADE_MS }));
      } else {
        y.set(
          withSpring(target, SHEET_SPRING, (finished) => {
            "worklet";
            if (finished) scheduleOnRN(arrived);
          }),
        );
      }
      return;
    }
    const done = () => onGone();
    if (reduce) fade.set(withTiming(0, { duration: FADE_MS }));
    else y.set(withTiming(closed, { duration: tablet ? FADE_MS : 250, easing: Easing.out(Easing.cubic) }));
    const timer = setTimeout(done, (reduce || tablet ? FADE_MS : 250) + 40);
    return () => clearTimeout(timer);
    // points are derived from the detents and the window; re-run only on these
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, measured]);

  const snapped = (i: number) => {
    haptics.selection();
    onDetentChange?.(i);
  };
  const dismiss = () => {
    haptics.soft();
    onClose();
  };
  const settle = (i: number) => {
    const target = points[i] ?? 0;
    if (reduce) y.set(target);
    else y.set(withSpring(target, SHEET_SPRING));
    if (i !== index.get()) {
      index.set(i);
      snapped(i);
    }
  };

  const top = points[0] ?? 0;
  const pan: PanGesture = usePanGesture({
    // a card or a menu on a wide screen does not drag (web dialogs and menus)
    enabled: !tablet && (dismissible !== false || points.length > 1),
    activeOffsetY: [-8, 8],
    failOffsetX: [-24, 24],
    onActivate: (e) => {
      "worklet";
      start.set(y.get());
      base.set(e.translationY);
    },
    onUpdate: (e) => {
      "worklet";
      // the content is scrolled: it scrolls back first, the sheet waits
      if (scrollY.get() > 1) {
        start.set(y.get());
        base.set(e.translationY);
        return;
      }
      let next = dragPosition(start.get(), e.translationY - base.get(), top, closed);
      if (dismissible === false) next = Math.min(next, points[points.length - 1] + 24);
      y.set(next);
    },
    onDeactivate: (e) => {
      "worklet";
      let i = pickSnap(y.get(), e.velocityY, points, closed);
      if (i < 0 && dismissible === false) i = points.length - 1;
      if (i < 0) {
        // as fast as it was thrown (a fling leaves at once, a slow let-go glides out)
        y.set(withTiming(closed, { duration: flingDuration(closed - y.get(), e.velocityY), easing: Easing.out(Easing.cubic) }));
        scheduleOnRN(dismiss);
        return;
      }
      y.set(withSpring(points[i], { ...SHEET_SPRING, velocity: e.velocityY }));
      if (i !== index.get()) {
        index.set(i);
        scheduleOnRN(snapped, i);
      }
    },
  });

  const backdrop = useAnimatedStyle(() => ({
    opacity: dim.get() * fade.get() * interpolate(y.get(), [top, closed], [1, 0], Extrapolation.CLAMP),
  }));
  const bottomInset = insets.bottom;
  // the card is centred in what the keyboard leaves (a floating iPad keyboard reports none)
  const frame = useAnimatedStyle(() => ({ paddingBottom: tablet ? Math.max(keyboard.get(), bottomInset) + 16 : keyboard.get() }));
  const tallest = panelHeight ?? (tablet ? Math.min(cardMax, popover ? Math.round(windowHeight * maxShare) : cardMax) : Math.round(windowHeight * maxShare));
  const topRoom = tablet ? windowHeight - insets.top - 32 : windowHeight - insets.top - 8;
  // the panel's size follows only the keyboard (layout props, so they change only while it moves)
  const panelSize = useAnimatedStyle(() => {
    const k = keyboard.get();
    // with the keyboard up the sheet gets shorter, so its top stays under the status bar
    const cap = k > 0 ? Math.max(120, Math.min(tallest, topRoom - k)) : tallest;
    return {
      paddingBottom: tablet ? (popover ? 8 : 16) : k > 0 ? 12 : 16 + bottomInset,
      maxHeight: cap,
      ...(panelHeight ? { height: Math.min(panelHeight, cap) } : null),
    };
  });
  // its movement is transform and opacity only: sliding and dragging never re-lay it out
  const panel = useAnimatedStyle(() => {
    // wide screens: the card rises a little and fades in, slightly grown
    const shown = tablet ? interpolate(y.get(), [0, closed], [1, 0], Extrapolation.CLAMP) : 1;
    // the editor's pose on top (all 1 / 0 when it is not in effect)
    const p = poseAt(hidden.get(), pose.get());
    const moved = y.get() + slide.get() + p.translateY;
    return {
      opacity: fade.get() * shown * p.opacity,
      transform: tablet
        ? [{ translateX: p.translateX }, { translateY: moved }, { scale: (0.97 + 0.03 * shown) * p.scale }, { scaleY: p.scaleY }]
        : [{ translateX: p.translateX }, { translateY: moved }, { scale: p.scale }, { scaleY: p.scaleY }],
    };
  });
  // the menu at the finger: placed once its height is known (physical left/top, see below)
  const place =
    popover && anchor
      ? placeMenu(anchor, { width: Math.min(MENU_WIDTH, windowWidth - 16), height: measured || 200 }, { width: windowWidth, height: windowHeight, top: insets.top, bottom: insets.bottom })
      : undefined;

  const canStep = points.length > 1;
  const handle = !!handleOnly && !scroll;
  const sheet = (
    <Animated.View
      testID={testID}
      nativeID={landed ? "sheet-landed" : undefined}
      accessibilityViewIsModal
      accessibilityRole={role}
      onAccessibilityEscape={onClose}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h && Math.abs(h - measured) > 1) setMeasured(h);
      }}
      style={[
        {
          maxHeight: panelHeight ?? Math.round(windowHeight * maxShare),
          height: panelHeight,
          backgroundColor: palette.frame,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          // no bar on the sheets (web, owner 2026-11-17): the top 28 px stay the drag zone
          paddingTop: scroll ? 12 : grabber ? 28 : 0,
        },
        tablet
          ? {
              width: popover ? Math.min(MENU_WIDTH, windowWidth - 16) : Math.min(tabletWidth, windowWidth - 32),
              alignSelf: "center",
              // web Dialog / ContextMenu: rounded all round, a border and the popover shadow
              borderTopLeftRadius: popover ? radius.card : radius.box,
              borderTopRightRadius: popover ? radius.card : radius.box,
              borderBottomLeftRadius: popover ? radius.card : radius.box,
              borderBottomRightRadius: popover ? radius.card : radius.box,
              borderWidth: 1,
              borderColor: palette.popoverBorder,
              shadowColor: palette.shadow,
              shadowOpacity: 0.3,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 8 },
              elevation: 12,
              paddingTop: scroll ? (popover ? 0 : 4) : grabber ? 20 : 0,
            }
          : null,
        panelStyle,
        place ? { position: "absolute", left: place.left, top: place.top } : null,
        panelSize,
        panel,
      ]}
    >
      {place ? (
        // the menu's own content keeps the app's direction (its wrapper is LTR for the placement)
        <View style={{ direction: isRTL() ? "rtl" : "ltr", flexShrink: 1, paddingTop: scroll ? 8 : 0 }}>
          {scroll ? (
            <GHScrollView
              ref={revealScroll}
              contentContainerStyle={{ paddingHorizontal: 8, gap: 8 }}
              bounces={false}
              {...keyboardScrollProps}
              scrollEventThrottle={16}
              onScroll={revealOnScroll}
            >
              <FormScope reveal={revealField}>{children}</FormScope>
            </GHScrollView>
          ) : (
            <FormScope>{children}</FormScope>
          )}
        </View>
      ) : scroll ? (
        <>
          <View
            accessible={canStep}
            accessibilityRole={canStep ? "adjustable" : undefined}
            accessibilityLabel={canStep ? t`Resize` : undefined}
            accessibilityActions={canStep ? [{ name: "increment" }, { name: "decrement" }] : undefined}
            onAccessibilityAction={(e) => {
              const i = index.get() + (e.nativeEvent.actionName === "increment" ? -1 : 1);
              if (i >= 0 && i < points.length) settle(i);
            }}
            style={{ alignSelf: "stretch", height: 16 }}
          />
          <GHScrollView
            ref={revealScroll}
            simultaneousWith={pan}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
            bounces={false}
            {...keyboardScrollProps}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollY.set(e.nativeEvent.contentOffset.y);
              revealOnScroll(e);
            }}
          >
            <FormScope reveal={revealField}>{children}</FormScope>
          </GHScrollView>
        </>
      ) : (
        <FormScope>{children}</FormScope>
      )}
      {handle ? (
        <GestureDetector gesture={pan}>
          <View style={{ position: "absolute", top: 0, start: 0, end: 0, height: 28 }} />
        </GestureDetector>
      ) : null}
    </Animated.View>
  );
  const scrim = (
    // web: dialogs dim the page; a context menu does not
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: popover ? "transparent" : palette.sheetScrim }, backdrop]}>
      <Pressable style={{ flex: 1 }} onPress={dismissible === false ? undefined : onClose} disabled={dismissible === false} accessibilityRole="button" accessibilityLabel={t`Close`} />
    </Animated.View>
  );
  if (popover) {
    return (
      // LTR here, so the menu's left/top are the finger's own (physical) coordinates
      <View style={{ flex: 1, direction: "ltr" }}>
        {scrim}
        {sheet}
      </View>
    );
  }
  return (
    <Animated.View style={[{ flex: 1, justifyContent: tablet ? "center" : "flex-end", paddingTop: insets.top + (tablet ? 16 : 8) }, frame]}>
      {scrim}
      {handle ? sheet : <GestureDetector gesture={pan}>{sheet}</GestureDetector>}
    </Animated.View>
  );
}

/** The bottom sheet (see the file header) */
export function Sheet(props: SheetProps) {
  return <SheetModal {...props} scroll />;
}
