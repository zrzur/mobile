import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { tintOf } from "@/ui/kit/Pill";
import { AText } from "@/ui/kit/Text";

import { PERK_LEVEL } from "./perks";

/**
 * The "Level 3" mark beside an option the server's level does not include
 * (proposal 0007): a lock and the level on a light tint, the app's pill size.
 */
export function LevelBadge({ level = PERK_LEVEL, testID }: { level?: number; testID?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityLabel={t`Needs a Level ${level} server`}
      style={{ height: 20, paddingHorizontal: 8, borderRadius: radius.full, backgroundColor: tintOf(palette.warningText, 0.12), alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4 }}
    >
      <Icon name="lock-simple" size="xs" color={palette.warningText} />
      <AText variant="caption" weight="semibold" color={palette.warningText} maxFontSizeMultiplier={1.3}>
        {t`Level ${level}`}
      </AText>
    </View>
  );
}

/** A line under a limit that was reached: the badge and what unlocks more */
export function LevelNote({ text, level = PERK_LEVEL, testID }: { text: string; level?: number; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <LevelBadge level={level} />
      <AText variant="small" color={palette.fg2} style={{ flexShrink: 1 }}>
        {text}
      </AText>
    </View>
  );
}

/** "Paused": something saved that the server's level no longer includes */
export function PausedBadge({ testID }: { testID?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ height: 20, paddingHorizontal: 8, borderRadius: radius.full, backgroundColor: tintOf(palette.muted, 0.12), alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon name="pause" size="xs" color={palette.fg2} />
      <AText variant="caption" weight="semibold" color={palette.fg2} maxFontSizeMultiplier={1.3}>
        {t({ message: "Paused", context: "level perks" })}
      </AText>
    </View>
  );
}
