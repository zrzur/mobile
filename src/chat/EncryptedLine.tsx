import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";

/**
 * In place of an encrypted message's text (web EncryptedPlaceholder): the
 * phone app cannot read end-to-end encrypted messages yet, so it marks them
 * instead of drawing an empty message (the note under the chat says where
 * they can be read).
 */
export function EncryptedLine() {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View testID="message-encrypted" style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
      <View style={{ paddingTop: 3 }}>
        <Icon name="lock-simple" size="sm" color={palette.muted} />
      </View>
      <AText variant="body" color={palette.muted} style={{ flexShrink: 1 }}>
        {t`Encrypted message`}
      </AText>
    </View>
  );
}

/**
 * In place of the message box in an end-to-end encrypted chat: the server
 * takes only encrypted messages there, and this phone cannot encrypt yet.
 */
export function EncryptedChatNote() {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View
      testID="encrypted-chat-note"
      accessibilityRole="summary"
      style={{ margin: 16, marginTop: 8, padding: 16, flexDirection: "row", alignItems: "center", gap: 14, borderRadius: radius.lg, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.borderSoft }}
    >
      <Icon name="lock-simple" size="xl" color={palette.fg2} />
      <View style={{ flex: 1, gap: 2 }}>
        <AText variant="bodyTight" weight="bold" color={palette.fg}>
          {t`This chat is end-to-end encrypted`}
        </AText>
        <AText variant="small" color={palette.fg2}>
          {t`Only the people in it can read it. Write here from Zrzur on the web or on your computer; the phone app can't encrypt messages yet.`}
        </AText>
      </View>
    </View>
  );
}
