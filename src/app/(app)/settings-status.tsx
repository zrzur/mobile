import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorText } from "@/auth/errorText";
import { type AuthError, toAuthError } from "@/auth/flow";
import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { ScreenHeader } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { AuthButton, BackButton, ErrorBox, FIELD_HEIGHT, TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { EmojiPicker } from "@/ui/emoji/EmojiPicker";
import { Icon } from "@/ui/Icon";
import { FieldLabel } from "@/ui/settings/server/controls";
import { PickerSheet, SelectField } from "@/ui/kit/Select";
import { customStatusPatch, STATUS_EXPIRIES, type StatusExpiry, statusEmojiOf } from "@/ui/settings/statusPatch";
import { TagEmoji } from "@/ui/threads/StartThreadSheet";

/** Custom status: an optional emoji, the text, and when it clears itself (web: modals/CustomStatus) */
export default function StatusSettings() {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const client = useClient();
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  // a snapshot on open: presence events must not replace the draft
  const [initial] = useState(() => self?.status);
  const [text, setText] = useState(initial?.text ?? "");
  const [emoji, setEmoji] = useState<string | undefined>(initial?.emoji ?? undefined);
  const keptExpiry = initial?.expires_at ?? undefined;
  const [expiry, setExpiry] = useState<StatusExpiry | "keep">(keptExpiry ? "keep" : "never");
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  const keptTime = () => {
    if (!keptExpiry) return "";
    const at = new Date(keptExpiry);
    const today = at.toDateString() === new Date().toDateString();
    return at.toLocaleString(i18n.locale, { ...(today ? {} : { weekday: "short", day: "numeric", month: "short" }), hour: "2-digit", minute: "2-digit" });
  };
  const expiryLabel = (choice: StatusExpiry | "keep") => {
    switch (choice) {
      case "keep":
        return t`Keep: until ${keptTime()}`;
      case "30m":
        return t`30 minutes`;
      case "1h":
        return t`1 hour`;
      case "4h":
        return t`4 hours`;
      case "today":
        return t`Today`;
      default:
        return t`Never`;
    }
  };
  const choices: (StatusExpiry | "keep")[] = keptExpiry ? ["keep", ...STATUS_EXPIRIES] : STATUS_EXPIRIES;

  async function save(clear: boolean) {
    if (!self || busy) return;
    setBusy(true);
    setError(null);
    try {
      const patch = clear
        ? customStatusPatch("")
        : customStatusPatch(text, { emoji, expiry: expiry === "keep" ? "never" : expiry, keepExpiresAt: expiry === "keep" ? keptExpiry : undefined });
      await self.edit(patch as never);
      router.back();
    } catch (err) {
      setError(toAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <AText accessibilityRole="header" variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }}>
          {t`Set your status`}
        </AText>
      </ScreenHeader>
      <View style={{ padding: 16, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <Pressable
            testID="status-emoji"
            accessibilityRole="button"
            accessibilityLabel={emoji ? t`Change the status emoji` : t`Choose an emoji`}
            onPress={() => setPicking(true)}
            style={({ pressed }) => ({
              width: FIELD_HEIGHT + 2,
              height: FIELD_HEIGHT + 2,
              borderRadius: radius.row,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? palette.navSelected : palette.field,
              borderWidth: 1,
              borderColor: palette.fieldBorder,
            })}
          >
            {emoji ? <TagEmoji emoji={emoji} size={22} /> : <Icon name="smiley" size="lg" color={palette.iconNeutral} />}
          </Pressable>
          <View style={{ flex: 1 }}>
            <TextField
              label={t`Custom status`}
              value={text}
              onChangeText={setText}
              maxLength={128}
              testID="status-text"
              returnKeyType="done"
              onSubmitEditing={() => void save(false)}
            />
          </View>
        </View>
        {emoji ? (
          <Pressable accessibilityRole="button" onPress={() => setEmoji(undefined)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Icon name="x" size="sm" color={palette.iconMuted} />
            <AText variant="small" color={palette.muted}>
              {t`Remove the emoji`}
            </AText>
          </Pressable>
        ) : null}
        <View style={{ gap: 8 }}>
          <FieldLabel>{t`Clear after`}</FieldLabel>
          <SelectField testID="status-expiry" label={t`Clear after`} value={expiryLabel(expiry)} onPress={() => setChoosing(true)} />
        </View>
        {error ? <ErrorBox message={errorText(i18n, error)} details={error.technical} /> : null}
        {width < 380 ? (
          // a narrow phone (German, Russian at 320 pt): Save full width, Clear status under it, both whole
          <View style={{ gap: 8 }}>
            <Button label={t`Save`} status={busy ? "submitting" : "ready"} onPress={() => void save(false)} fill />
            <Button label={t`Clear status`} variant="ghost" icon="x" testID="status-clear" onPress={() => void save(true)} fill />
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <BackButton label={t`Clear status`} icon="x" testID="status-clear" onPress={() => void save(true)} />
            <AuthButton status={busy ? "submitting" : "ready"} onPress={() => void save(false)}>
              {t`Save`}
            </AuthButton>
          </View>
        )}
      </View>
      <PickerSheet
        visible={choosing}
        title={t`Clear after`}
        options={choices.map((c) => ({ value: c, label: expiryLabel(c) }))}
        value={expiry}
        onPick={setExpiry}
        onClose={() => setChoosing(false)}
        testID="status-expiry-sheet"
      />
      <EmojiPicker
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={(entry) => {
          setEmoji(statusEmojiOf(entry));
          setPicking(false);
        }}
        testID="status-emoji-picker"
      />
    </SafeAreaView>
  );
}
