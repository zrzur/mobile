import { Plural } from "@lingui/react/macro";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";

/** Messages from people the reader blocked, folded into one quiet line (web: BlockedMessage) */
export function BlockedRow({ count }: { count: number }) {
  const { palette } = useTheme();
  return (
    <View testID="blocked-messages" style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, paddingVertical: 6, paddingHorizontal: 16 }}>
      <Icon name="x" size="sm" color={palette.muted} />
      <AText variant="small" color={palette.muted}>
        <Plural value={count} one="# blocked message" other="# blocked messages" />
      </AText>
    </View>
  );
}
