import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/auth/parts";
import { Icon, type IconName } from "@/ui/Icon";

/** A titled block of the event page (web: SettingsSection) */
export function Section({ title, description, children, testID }: { title?: string; description?: string; children: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ gap: 12 }}>
      {title || description ? (
        <View style={{ gap: 4 }}>
          {title ? (
            <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header">
              {title}
            </AText>
          ) : null}
          {description ? (
            <AText variant="small" color={palette.fg2}>
              {description}
            </AText>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A filled box for words and small forms (web: SettingsFormPanel) */
export function Panel({ children, testID }: { children: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ padding: 16, borderRadius: radius.lg, backgroundColor: palette.field, gap: 12 }}>
      {children}
    </View>
  );
}

/**
 * A row of a RowGroup with an icon, a title, a line under it and something
 * at the end (web: SettingsRow). With `onPress` the whole row is a button.
 */
export function InfoRow({
  icon,
  leading,
  title,
  text,
  first,
  end,
  onPress,
  danger,
  disabled,
  testID,
}: {
  icon?: IconName;
  leading?: ReactNode;
  title: string;
  text?: string;
  first?: boolean;
  end?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  const body = (pressed: boolean) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 56,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.divider,
        backgroundColor: pressed ? palette.navSelected : "transparent",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {leading ?? (icon ? <Icon name={icon} size="lg" color={danger ? palette.danger : palette.iconNeutral} /> : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <AText autoDir variant="bodyLarge" weight="medium" color={danger ? palette.danger : palette.fg}>
          {title}
        </AText>
        {text ? (
          <AText variant="small" color={palette.muted}>
            {text}
          </AText>
        ) : null}
      </View>
      {end}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body(false)}</View>;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityHint={text} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/** A problem in plain words, under the tools that caused it */
export function Problem({ text, testID }: { text?: string; testID?: string }) {
  const { palette } = useTheme();
  if (!text) return null;
  return (
    <AText testID={testID} variant="small" color={palette.danger} accessibilityRole="alert">
      {text}
    </AText>
  );
}
