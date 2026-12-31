import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";

import { ServerTagBadge } from "./ServerTagBadge";
import { useServerTag, type WornServerTag } from "./serverTags";

/**
 * The server tag a person wears, after their name (web ServerTag): a calm
 * pill one step lighter than what it sits on, the badge in the tag's
 * colour and up to four characters in the text colour. The tag reads left
 * to right in every language. Nothing is drawn while the person wears none.
 */
export function ServerTag({ userId, look }: { userId?: string; look?: Pick<WornServerTag, "tag" | "badge" | "colour"> | null }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const worn = useServerTag(look === undefined ? userId : undefined);
  const tag = look === undefined ? worn : look;
  if (!tag?.tag) return null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t`Server tag ${tag.tag}`}
      testID="server-tag"
      style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 20, paddingStart: 4, paddingEnd: 7, borderRadius: radius.sm, backgroundColor: palette.tonal, flexShrink: 0 }}
    >
      <ServerTagBadge name={tag.badge} colour={tag.colour} size={16} />
      <AText variant="caption" weight="semibold" color={palette.fg} maxFontSizeMultiplier={1.2} style={{ writingDirection: "ltr" }}>
        {tag.tag}
      </AText>
    </View>
  );
}
