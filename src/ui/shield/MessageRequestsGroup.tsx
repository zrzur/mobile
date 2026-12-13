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
 *
 * With `spam`, the Spam folder under it (proposal 0026, web SpamFolder):
 * requests from accounts that look like mass senders. They never notify,
 * so its count is quiet, not the accent colour.
 */
export function MessageRequestsGroup({ count, spam = false, children }: { count: number; spam?: boolean; children: React.ReactNode }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState(false);
  if (count <= 0) return null;
  const title = spam ? t`Spam requests` : t`Message requests`;
  return (
    <View testID={spam ? "spam-requests" : "message-requests"} style={{ gap: 4, marginBottom: 8 }}>
      <Pressable
        testID={spam ? "spam-requests-toggle" : "message-requests-toggle"}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count}`}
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
        <Icon name={spam ? "warning-octagon" : "shield-check"} size="md" color={spam ? palette.fg2 : palette.fg} />
        <AText variant="label" weight="semibold" color={spam ? palette.fg2 : palette.fg} numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </AText>
        <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.full, backgroundColor: spam ? palette.tonal : palette.accent, alignItems: "center", justifyContent: "center" }}>
          <AText variant="caption" weight="semibold" color={spam ? palette.fg2 : palette.onAccent} maxFontSizeMultiplier={1.2}>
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
            {spam
              ? t`Requests from accounts that look like mass senders. They don't notify you. Accept one to move it to your conversations.`
              : t`Zrzur Shield keeps first messages from people who aren't your friends here until you accept them.`}
          </AText>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}
