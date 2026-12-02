import { Image } from "expo-image";
import { memo, useState } from "react";
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture, useExclusiveGestures, useCompetingGestures } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const MAX_SCALE = 5;

/**
 * One image at full size: pinch to zoom (1×–5×), drag while zoomed, double
 * tap to zoom in or back out. Runs on the UI thread, so it stays smooth on
 * weak phones. `onZoom` says when the image leaves or returns to 1× (the
 * pager stops paging while zoomed).
 */
export const ZoomableImage = memo(function ZoomableImage({
  uri,
  width,
  height,
  label,
  onZoom,
  onTap,
}: {
  uri: string;
  width: number;
  height: number;
  label?: string;
  onZoom: (zoomed: boolean) => void;
  onTap: () => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const zoom = (z: boolean) => {
    setZoomed(z);
    onZoom(z);
  };
  const scale = useSharedValue(1);
  const saved = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const clamp = (value: number, s: number, size: number) => {
    "worklet";
    const limit = Math.max(0, (size * s - size) / 2);
    return Math.min(limit, Math.max(-limit, value));
  };

  const reset = () => {
    "worklet";
    scale.value = withTiming(1);
    saved.value = 1;
    x.value = withTiming(0);
    y.value = withTiming(0);
    scheduleOnRN(zoom, false);
  };

  // where the fingers met (from the centre) and where the picture was then
  const focalX = useSharedValue(0);
  const focalY = useSharedValue(0);

  const pinch = usePinchGesture({
    onActivate: (e) => {
      "worklet";
      saved.value = scale.value;
      startX.value = x.value;
      startY.value = y.value;
      focalX.value = e.focalX - width / 2;
      focalY.value = e.focalY - height / 2;
    },
    onUpdate: (e) => {
      "worklet";
      const next = Math.min(MAX_SCALE, Math.max(0.8, saved.value * e.scale));
      // the point under the fingers stays under them (a pinch zooms there, not at the middle),
      // and moving both fingers moves the picture with them
      const ratio = next / saved.value;
      x.value = focalX.value - (focalX.value - startX.value) * ratio + (e.focalX - width / 2 - focalX.value);
      y.value = focalY.value - (focalY.value - startY.value) * ratio + (e.focalY - height / 2 - focalY.value);
      scale.value = next;
    },
    onDeactivate: () => {
      "worklet";
      if (scale.value <= 1.02) reset();
      else {
        saved.value = scale.value;
        x.value = clamp(x.value, scale.value, width);
        y.value = clamp(y.value, scale.value, height);
        scheduleOnRN(zoom, true);
      }
    },
  });

  // only while zoomed: at 1× a sideways swipe belongs to the pager
  const pan = usePanGesture({
    enabled: zoomed,
    // two fingers belong to the pinch, which moves the picture with them
    minPointers: 1,
    maxPointers: 1,
    onActivate: () => {
      "worklet";
      startX.value = x.value;
      startY.value = y.value;
    },
    onUpdate: (e) => {
      "worklet";
      if (scale.value <= 1) return;
      x.value = clamp(startX.value + e.translationX, scale.value, width);
      y.value = clamp(startY.value + e.translationY, scale.value, height);
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onDeactivate: (e) => {
      "worklet";
      if (e.canceled) return;
      if (scale.value > 1) reset();
      else {
        scale.value = withTiming(2.5);
        saved.value = 2.5;
        scheduleOnRN(zoom, true);
      }
    },
  });

  const singleTap = useTapGesture({
    numberOfTaps: 1,
    onDeactivate: (e) => {
      "worklet";
      if (!e.canceled) scheduleOnRN(onTap);
    },
  });

  // pinch and drag start at once; a tap only when no pinch began (pinch used to wait for both taps to fail)
  const gesture = useCompetingGestures(useSimultaneousGestures(pinch, pan), useExclusiveGestures(doubleTap, singleTap));

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  return (
    // the fingers are read on a frame that never scales, so their points stay in the picture's own space
    <GestureDetector gesture={gesture}>
      <Animated.View style={{ width, height }}>
      <Animated.View style={[{ width, height, alignItems: "center", justifyContent: "center" }, style]}>
        <Image
          source={{ uri }}
          style={{ width, height }}
          contentFit="contain"
          cachePolicy="memory-disk"
          accessibilityLabel={label}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
});
