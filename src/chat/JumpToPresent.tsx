import { useLingui } from "@lingui/react/macro";
import { Pressable, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";

import { RollingCount } from "./reactions/RollingCount";

/**
 * Back to the newest messages (web bars/JumpToBottom on a phone): 44 px,
 * radius 14, the raised surface with a hairline and no shadow, a secondary
 * arrow, and the count of new messages in a 20 px badge whose digits roll.
 */
export function JumpToPresent({ unseen, onPress, testID = "jump-to-present" }: { unseen: number; onPress: () => void; testID?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  // the same words as CountBadge
  const count = unseen;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={t`Jump to present`}
      onPress={onPress}
      style={({ pressed }) => ({
        position: "absolute",
        end: 12,
        bottom: 12,
        width: 44,
        height: 44,
        borderRadius: radius.lg,
        backgroundColor: pressed ? palette.navSelected : palette.field,
        borderWidth: 1,
        borderColor: palette.popoverBorder,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Icon name="caret-down" size="md" color={palette.fg2} />
      {unseen > 0 ? (
        <View
          accessibilityLabel={t`${count} unread`}
          style={{ position: "absolute", top: -6, end: -6, minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.full, backgroundColor: palette.mentionBadge, alignItems: "center", justifyContent: "center" }}
        >
          <RollingCount value={unseen} text={unseen > 99 ? "99+" : String(unseen)} variant="micro" weight="bold" color={palette.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
}
