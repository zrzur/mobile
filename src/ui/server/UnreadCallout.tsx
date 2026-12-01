import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";
import { PressScale } from "@/ui/kit/Press";
import { useReduceMotion } from "@/ui/kit/motion";

import type { Callout } from "./calloutLogic";

/**
 * The pill over the channel list when unread or mentioned channels are
 * scrolled off (web: UnreadCallout): "New unreads", or the mention count in
 * the mention colour. A tap scrolls to the nearest of them.
 */
export function UnreadCalloutPill({ callout, onPress, bottom = 8 }: { callout: Callout | undefined; onPress: () => void; bottom?: number }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  if (!callout) return null;
  const mentions = callout.mentions > 0;
  const colour = palette.onAccent;
  const label = mentions ? t`${plural(callout.mentions, { one: "# new mention", other: "# new mentions" })}` : t`New unreads`;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", start: 0, end: 0, alignItems: "center", zIndex: 1, ...(callout.direction === "above" ? { top: 8 } : { bottom }) }}
    >
      <Animated.View entering={FadeIn.duration(reduce ? 0 : 100)} exiting={FadeOut.duration(reduce ? 0 : 100)}>
        <PressScale
          testID="unread-callout"
          haptic="selection"
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            borderRadius: radius.full,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            backgroundColor: mentions ? palette.mentionBadge : palette.accent,
            shadowColor: palette.shadow,
            shadowOpacity: 1,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 2 },
            elevation: 4,
          }}
        >
          <Icon name={callout.direction === "above" ? "caret-up" : "caret-down"} size="md" color={colour} />
          <AText variant="small" weight="semibold" color={colour} numberOfLines={1}>
            {label}
          </AText>
        </PressScale>
      </Animated.View>
    </View>
  );
}
