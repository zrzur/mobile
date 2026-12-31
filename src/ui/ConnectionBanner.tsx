import { useLingui } from "@lingui/react/macro";
import { useNetworkState } from "expo-network";
import { useEffect, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeInUp, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConnection } from "@/client/ClientProvider";
import {
  bannerDelay,
  bannerKind,
  type BannerKind,
  mixHex,
} from "@/client/connection";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { withPhoneNetwork } from "@/ui/home/network";
import { FADE_MS, useReduceMotion } from "@/ui/kit/motion";

import { AText } from "@/ui/kit/Text";

/**
 * The connection pill (web: the phone Titlebar status, since 2026-11-18): a
 * floating pill at the top centre, just under the screen header (safe area +
 * header + 8), with the popover lift; it moves nothing. Under the header, not
 * over it: on the header it hid the conversation's name, the call buttons and
 * Add friend (K43). Hidden while connected; "Connecting…" shows only after
 * 1.5 s so a quick start never flashes it; a lasting problem shows at once
 * with "Reconnect now". When the phone itself says it has no network
 * (expo-network), "Device is offline" shows at once. Mounted once, in the
 * signed-in layout.
 */
/** ScreenHeader's height on a phone (src/ui/app/parts.tsx) */
const HEADER_HEIGHT = 64;
/** a page header inside a tablet's pane (ScreenHeader in a wide pane) */
const PANE_HEADER_HEIGHT = 56;

/**
 * `inPane`: drawn inside a tablet's page pane (below its top safe area, under its 56 px header),
 * so the pill is centred over the page, not across the pane divider.
 */
export function ConnectionPill({ inPane = false }: { inPane?: boolean } = {}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReduceMotion();
  const { status, everConnected, configFailed, reconnect } = useConnection();
  const network = useNetworkState();
  const kind = withPhoneNetwork(
    bannerKind(status, everConnected, configFailed),
    network,
  );
  // the delayed kind whose wait is over; reset once connected, so the next problem waits again
  const [waited, setWaited] = useState<BannerKind | null>(null);
  if (!kind && waited !== null) setWaited(null);

  useEffect(() => {
    if (!kind || !bannerDelay(kind)) return;
    const timer = setTimeout(() => setWaited(kind), bannerDelay(kind));
    return () => clearTimeout(timer);
  }, [kind]);

  const visible = kind && (!bannerDelay(kind) || waited === kind) ? kind : null;
  if (!visible) return null;

  const text =
    visible === "connecting"
      ? t`Connecting…`
      : visible === "reconnecting"
        ? t`Reconnecting…`
        : visible === "offline"
          ? t`Device is offline`
          : t`Disconnected`;
  const canRetry = visible === "offline" || visible === "disconnected";

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: inPane ? PANE_HEADER_HEIGHT + 8 : insets.top + HEADER_HEIGHT + 8,
        start: 12,
        end: 12,
        alignItems: "center",
        zIndex: 20,
      }}
    >
      <Animated.View
        testID="connection-banner"
        accessibilityLiveRegion="polite"
        accessibilityRole="summary"
        entering={reduce ? FadeIn.duration(FADE_MS) : FadeInUp.duration(220)}
        exiting={FadeOut.duration(FADE_MS)}
        style={{
          maxWidth: width - 24,
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: radius.full,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          // a wrapping row: centre its lines too, or one line sits at the top of the pill (tablet)
          alignContent: "center",
          justifyContent: "center",
          columnGap: 8,
          backgroundColor: mixHex(palette.idle, palette.frame, 18),
          // web --z-popover-lift: 0 12px 32px rgb(0 0 0 / .45)
          shadowColor: palette.shadow,
          shadowOpacity: 0.45,
          shadowRadius: 32,
          shadowOffset: { width: 0, height: 12 },
          elevation: 12,
        }}
      >
        <AText
          variant="small"
          weight="semibold"
          color={palette.fg}
          style={{ textAlign: "center" }}
        >
          {text}
        </AText>
        {canRetry ? (
          <Pressable
            testID="connection-retry"
            accessibilityRole="button"
            onPress={reconnect}
            hitSlop={4}
            style={{
              minHeight: 44,
              paddingHorizontal: 8,
              justifyContent: "center",
            }}
          >
            <AText
              variant="small"
              weight="semibold"
              color={palette.accentText}
              style={{ textDecorationLine: "underline" }}
            >
              {t`Reconnect now`}
            </AText>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
