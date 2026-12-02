import { Image } from "expo-image";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture, useExclusiveGestures, useCompetingGestures } from "react-native-gesture-handler";
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withDecay, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { flingDuration, SHEET_SPRING, useReduceMotion } from "@/ui/kit/motion";

import { clampPan, closesViewer, fitted, panLimit, pinchScale, settleScale, TAP_SCALE, zoomOffset } from "./zoomMath";

/**
 * One image at full size: pinch to zoom (1×–5×, giving way a little past
 * either end and springing back), drag while zoomed (it coasts with the
 * finger's speed and stops at the picture's edges, not the screen's), and
 * double tap to zoom in where the finger is, or back out. At 1× a swipe down
 * closes the viewer (`onDismiss`; `dim` goes 1 → 0 with it, for the
 * backdrop). Runs on the UI thread, so it stays smooth on weak phones.
 * `onZoom` says when the image leaves or returns to 1× (the pager stops
 * paging while zoomed, from the first moment of a pinch). Reduce motion:
 * zoom steps happen at once; the fingers still move it directly.
 */
export const ZoomableImage = memo(function ZoomableImage({
  uri,
  width,
  height,
  label,
  onZoom,
  onTap,
  onDismiss,
  dim,
}: {
  uri: string;
  width: number;
  height: number;
  label?: string;
  onZoom: (zoomed: boolean) => void;
  onTap: () => void;
  onDismiss?: () => void;
  dim?: SharedValue<number>;
}) {
  const reduce = useReduceMotion();
  const [zoomed, setZoomed] = useState(false);
  const latest = useRef({ onZoom, onTap, onDismiss });
  latest.current = { onZoom, onTap, onDismiss };
  const zoom = useCallback((z: boolean) => {
    setZoomed(z);
    latest.current.onZoom(z);
  }, []);
  const tap = useCallback(() => latest.current.onTap(), []);
  const dismiss = useCallback(() => latest.current.onDismiss?.(), []);
  // the picture's own size, once loaded: the drag stops at its edges, not in the letterbox
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const box = fitted(natural.width, natural.height, width, height);
  const boxW = box.width;
  const boxH = box.height;

  const scale = useSharedValue(1);
  const saved = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  // the swipe down to close, at 1×
  const drop = useSharedValue(0);
  const fallbackDim = useSharedValue(1);
  const backdrop = dim ?? fallbackDim;
  // where the fingers met (from the centre) and where the picture was then
  const focalX = useSharedValue(0);
  const focalY = useSharedValue(0);

  const gesture = useMemo(() => {
    const to = (value: number, target: number) => {
      "worklet";
      return reduce ? target : withSpring(target, SHEET_SPRING);
    };
    const reset = () => {
      "worklet";
      scale.set(to(scale.get(), 1));
      saved.set(1);
      x.set(to(x.get(), 0));
      y.set(to(y.get(), 0));
      scheduleOnRN(zoom, false);
    };
    return { to, reset };
  }, [reduce, scale, saved, x, y, zoom]);

  const pinch = usePinchGesture(
    useMemo(
      () => ({
        onActivate: (e: { focalX: number; focalY: number }) => {
          "worklet";
          saved.set(scale.get());
          startX.set(x.get());
          startY.set(y.get());
          focalX.set(e.focalX - width / 2);
          focalY.set(e.focalY - height / 2);
          // the pager stops at once, not only after the first pinch ends
          if (scale.get() <= 1) scheduleOnRN(zoom, true);
        },
        onUpdate: (e: { scale: number; focalX: number; focalY: number }) => {
          "worklet";
          const next = pinchScale(saved.get() * e.scale);
          // the point under the fingers stays under them (a pinch zooms there, not at the middle),
          // and moving both fingers moves the picture with them
          const ratio = next / saved.get();
          x.set(focalX.get() - (focalX.get() - startX.get()) * ratio + (e.focalX - width / 2 - focalX.get()));
          y.set(focalY.get() - (focalY.get() - startY.get()) * ratio + (e.focalY - height / 2 - focalY.get()));
          scale.set(next);
        },
        onDeactivate: () => {
          "worklet";
          const s = settleScale(scale.get());
          if (s <= 1.02) {
            gesture.reset();
            return;
          }
          // into range and inside the picture's edges with a spring, not a jump
          saved.set(s);
          scale.set(gesture.to(scale.get(), s));
          x.set(gesture.to(x.get(), clampPan(x.get(), panLimit(boxW, width, s))));
          y.set(gesture.to(y.get(), clampPan(y.get(), panLimit(boxH, height, s))));
        },
      }),
      [gesture, boxW, boxH, width, height, scale, saved, x, y, startX, startY, focalX, focalY, zoom],
    ),
  );

  // while zoomed: drag the picture (at 1× a sideways swipe belongs to the pager)
  const pan = usePanGesture(
    useMemo(
      () => ({
        enabled: zoomed,
        // two fingers belong to the pinch, which moves the picture with them
        minPointers: 1,
        maxPointers: 1,
        onActivate: () => {
          "worklet";
          startX.set(x.get());
          startY.set(y.get());
        },
        onUpdate: (e: { translationX: number; translationY: number }) => {
          "worklet";
          const s = scale.get();
          if (s <= 1) return;
          x.set(clampPan(startX.get() + e.translationX, panLimit(boxW, width, s)));
          y.set(clampPan(startY.get() + e.translationY, panLimit(boxH, height, s)));
        },
        onDeactivate: (e: { velocityX: number; velocityY: number }) => {
          "worklet";
          const s = scale.get();
          if (s <= 1 || reduce) return;
          // it coasts on with the finger's speed and stops at the edges
          const lx = panLimit(boxW, width, s);
          const ly = panLimit(boxH, height, s);
          x.set(withDecay({ velocity: e.velocityX, clamp: [-lx, lx] }));
          y.set(withDecay({ velocity: e.velocityY, clamp: [-ly, ly] }));
        },
      }),
      [zoomed, reduce, boxW, boxH, width, height, scale, x, y, startX, startY],
    ),
  );

  // at 1×: a swipe down closes the viewer (sideways stays the pager's)
  const close = usePanGesture(
    useMemo(
      () => ({
        enabled: !zoomed && !!onDismiss,
        activeOffsetY: 12,
        failOffsetY: -12,
        failOffsetX: [-12, 12] as [number, number],
        onUpdate: (e: { translationY: number }) => {
          "worklet";
          const dy = Math.max(0, e.translationY);
          drop.set(dy);
          backdrop.set(1 - Math.min(1, dy / (height * 0.6)));
        },
        onDeactivate: (e: { translationY: number; velocityY: number }) => {
          "worklet";
          if (closesViewer(e.translationY, e.velocityY)) {
            // away as fast as it was thrown, then closed
            const away = height;
            if (reduce) {
              scheduleOnRN(dismiss);
              return;
            }
            backdrop.set(withTiming(0, { duration: flingDuration(away - drop.get(), e.velocityY) }));
            drop.set(
              withTiming(away, { duration: flingDuration(away - drop.get(), e.velocityY) }, (finished) => {
                "worklet";
                if (finished) scheduleOnRN(dismiss);
              }),
            );
            return;
          }
          drop.set(reduce ? 0 : withSpring(0, { ...SHEET_SPRING, velocity: e.velocityY }));
          backdrop.set(reduce ? 1 : withSpring(1, SHEET_SPRING));
        },
      }),
      [zoomed, onDismiss, reduce, height, drop, backdrop, dismiss],
    ),
  );

  const doubleTap = useTapGesture(
    useMemo(
      () => ({
        numberOfTaps: 2,
        onDeactivate: (e: { canceled: boolean; x: number; y: number }) => {
          "worklet";
          if (e.canceled) return;
          if (scale.get() > 1) {
            gesture.reset();
            return;
          }
          // in where the finger is, not at the middle
          saved.set(TAP_SCALE);
          scale.set(gesture.to(1, TAP_SCALE));
          x.set(gesture.to(0, zoomOffset(e.x - width / 2, TAP_SCALE, panLimit(boxW, width, TAP_SCALE))));
          y.set(gesture.to(0, zoomOffset(e.y - height / 2, TAP_SCALE, panLimit(boxH, height, TAP_SCALE))));
          scheduleOnRN(zoom, true);
        },
      }),
      [gesture, boxW, boxH, width, height, scale, saved, x, y, zoom],
    ),
  );

  const singleTap = useTapGesture(
    useMemo(
      () => ({
        numberOfTaps: 1,
        onDeactivate: (e: { canceled: boolean }) => {
          "worklet";
          if (!e.canceled) scheduleOnRN(tap);
        },
      }),
      [tap],
    ),
  );

  // pinch and drag start at once; a tap only when no pinch began (pinch used to wait for both taps to fail)
  const all = useCompetingGestures(useSimultaneousGestures(pinch, pan, close), useExclusiveGestures(doubleTap, singleTap));

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() + drop.get() }, { scale: scale.get() * (1 - Math.min(0.15, drop.get() / (height * 4))) }],
  }));

  return (
    // the fingers are read on a frame that never scales, so their points stay in the picture's own space
    <GestureDetector gesture={all}>
      <Animated.View style={{ width, height }}>
        <Animated.View style={[{ width, height, alignItems: "center", justifyContent: "center" }, style]}>
          <Image
            source={{ uri }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
            accessibilityLabel={label}
            accessibilityIgnoresInvertColors
            onLoad={(e) => setNatural({ width: e.source.width, height: e.source.height })}
          />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
});
