import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/auth/parts";
import type { IconName } from "@/ui/Icon";
import { ListRow } from "@/ui/kit/ListRow";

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
  return <ListRow size="lg" first={first} icon={icon} leading={leading} title={title} autoDir description={text} end={end} onPress={onPress} danger={danger} disabled={disabled} testID={testID} />;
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
