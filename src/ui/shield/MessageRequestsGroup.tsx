import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";
import { hit, radius } from "@/theme/tokens";
import { AText, Icon, Turn } from "@/ui/kit";
import { haptics } from "@/ui/kit/haptics";
import { MOTION_MS, useReduceMotion } from "@/ui/kit/motion";

/**
 * Zrzur Shield: "Message requests" at the top of the conversations, closed
 * until opened (web MessageRequestsGroup). Conversations someone who isn't
 * a friend started wait here until they are accepted; nothing is shown
 * when there are none.
 */
export function MessageRequestsGroup({ count, children }: { count: number; children: React.ReactNode }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState(false);
  if (count <= 0) return null;
  return (
    <View testID="message-requests" style={{ gap: 4, marginBottom: 8 }}>
      <Pressable
        testID="message-requests-toggle"
        accessibilityRole="button"
        accessibilityLabel={`${t`Message requests`}, ${count}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptics.selection();
          setOpen(!open);
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: hit.min,
          marginHorizontal: 16,
          paddingVertical: 6,
          paddingHorizontal: 8,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: palette.borderSoft,
          backgroundColor: pressed ? palette.navSelected : palette.field,
        })}
      >
        <Icon name="shield-check" size="md" color={palette.fg} />
        <AText variant="label" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
          {t`Message requests`}
        </AText>
        <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.full, backgroundColor: palette.accent, alignItems: "center", justifyContent: "center" }}>
          <AText variant="caption" weight="semibold" color={palette.onAccent} maxFontSizeMultiplier={1.2}>
            {count > 99 ? "99+" : String(count)}
          </AText>
        </View>
        <Turn deg={open ? 180 : 0}>
          <Icon name="caret-down" size="md" color={palette.fg2} />
        </Turn>
      </Pressable>
      {open ? (
        <Animated.View entering={reduce ? undefined : FadeIn.duration(180)} exiting={reduce ? undefined : FadeOut.duration(MOTION_MS.exit)}>
          <AText variant="caption" color={palette.fg2} style={{ marginHorizontal: 24, marginBottom: 4 }}>
            {t`Zrzur Shield keeps first messages from people who aren't your friends here until you accept them.`}
          </AText>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}
