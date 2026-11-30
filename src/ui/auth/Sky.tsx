import { memo, useEffect, useState } from "react";
import { I18nManager, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { G, Path } from "react-native-svg";

import { useReduceMotion } from "../kit/motion";

import { SKY_H, SKY_W, skyFlight, skyFlock, skyLayers, skyScattered } from "./flock";

const AnimatedG = Animated.createAnimatedComponent(G);

const FLOCK = skyFlock();
const FLIGHT = skyFlight(FLOCK, skyScattered());
const LAYERS = skyLayers(FLOCK);
const ease = Easing.bezierFn(0.2, 0, 0, 1);

/** The fly-in plays once per app session, like on the web */
let flownIn = false;

type Flight = { d: string; dx: number; dy: number; o: number };

function FlyingBird({ flight, index, progress }: { flight: Flight; index: number; progress: SharedValue<number> }) {
  const animatedProps = useAnimatedProps(() => {
    const ms = progress.value * 800 - (index % 24) * 8;
    const move = ease(Math.min(1, Math.max(0, ms / 560)));
    const fade = Math.min(1, Math.max(0, ms / 320));
    return {
      opacity: fade * flight.o,
      transform: [{ translateX: flight.dx * (1 - move) }, { translateY: flight.dy * (1 - move) }],
    } as object;
  });
  return (
    <AnimatedG animatedProps={animatedProps}>
      <Path d={flight.d} />
    </AnimatedG>
  );
}

/**
 * Birds behind the top of the auth pages (fg-muted). Not interactive and
 * hidden from screen readers; mirrored in right-to-left.
 */
export const Sky = memo(function Sky({ color }: { color: string }) {
  const reduced = useReduceMotion();
  const [flying, setFlying] = useState(() => !flownIn && !reduced);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!flying) return;
    flownIn = true;
    progress.value = withTiming(1, { duration: 800, easing: Easing.linear });
    const done = setTimeout(() => setFlying(false), 800);
    return () => clearTimeout(done);
  }, [flying, progress]);

  return (
    <View
      pointerEvents="none"
      aria-hidden
      style={[StyleSheet.absoluteFill, I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : null]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${SKY_W} ${SKY_H}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <G fill={color}>
          {flying
            ? FLIGHT.map((flight, i) => <FlyingBird key={i} flight={flight} index={i} progress={progress} />)
            : LAYERS.map((layer) => (
                <Path key={layer.opacity} d={layer.d} fillOpacity={layer.opacity} />
              ))}
        </G>
      </Svg>
    </View>
  );
});
