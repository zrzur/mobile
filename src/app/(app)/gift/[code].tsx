import { useLingui } from "@lingui/react/macro";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useTheme } from "@/theme/ThemeProvider";
import { AText, ScreenHeader } from "@/ui/kit";
import { GiftLinkCard } from "@/ui/gift/GiftLinkCard";

/**
 * A gift link opened from outside a chat (web /gift/{code}: its card in a
 * window): what it gives, and Redeem.
 */
export default function GiftPage() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right"]}>
      <ScreenHeader back modal>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
          {t`Gift link`}
        </AText>
      </ScreenHeader>
      <View style={{ padding: 16 }}>
        <GiftLinkCard code={typeof code === "string" ? code : ""} />
      </View>
    </SafeAreaView>
  );
}
