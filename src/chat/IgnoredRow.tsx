import { Plural, Trans } from "@lingui/react/macro";
import { Pressable } from "react-native";

import { toggleIgnoredRun } from "@/client/ignored";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";

/**
 * Messages from someone the reader ignores, folded into one quiet line
 * that shows them when asked (web: IgnoredMessage). The look is the
 * blocked row's, with Show / Hide.
 */
export function IgnoredRow({ count, ids, shown }: { count: number; ids: string[]; shown: boolean }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID="ignored-messages"
      accessibilityRole="button"
      accessibilityState={{ expanded: shown }}
      onPress={() => toggleIgnoredRun(ids, shown)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 12,
        paddingVertical: 6,
        paddingHorizontal: 16,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name="eye-slash" size="sm" color={palette.muted} />
      <AText variant="small" color={palette.muted}>
        <Plural value={count} one="# ignored message" other="# ignored messages" />
      </AText>
      <AText variant="small" weight="semibold" color={palette.accentText}>
        {shown ? <Trans>Hide</Trans> : <Trans>Show</Trans>}
      </AText>
    </Pressable>
  );
}
