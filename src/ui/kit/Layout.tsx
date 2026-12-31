/**
 * The building blocks screens and sheets are laid out with, one of each:
 *
 *   Card         a rounded box on the field fill (radius lg, padding 16, gap 12)
 *   Divider      a hairline, or a hairline with a word in the middle (a date)
 *   SheetHeader  a sheet's or a dialog's title, with an optional back arrow,
 *                close cross or something at the end
 *   ListHeading  a small title above a group of rows or chips, with an
 *                optional muted line (the "Recent" over a list)
 *
 * Screens use these instead of drawing their own boxes and titles.
 */
import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { type AccessibilityRole, type StyleProp, View, type ViewStyle } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { border, radius } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { IconButton } from "./IconButton";
import { AText } from "./Text";

/** A rounded box on the field fill. `tone` tints its edge for a warning or a danger. */
export function Card({
  children,
  padding = 16,
  gap = 12,
  tone,
  style,
  accessibilityRole,
  accessibilityLabel,
  testID,
}: {
  children: ReactNode;
  padding?: 0 | 8 | 12 | 16;
  gap?: number;
  tone?: "warning" | "danger";
  style?: StyleProp<ViewStyle>;
  /** what the box is to a screen reader, when it is one thing (a list, a summary) */
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { palette } = useTheme();
  const edge = tone === "danger" ? palette.danger : tone === "warning" ? palette.warningText : undefined;
  return (
    <View
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      style={[{ padding, gap, borderRadius: radius.box, backgroundColor: palette.field, borderWidth: 1, borderColor: edge ?? palette.cardBorder, overflow: padding === 0 ? "hidden" : undefined }, style]}
    >
      {children}
    </View>
  );
}

/** A hairline across (inset from the sides when asked); with `label`, the word sits in a gap in the middle */
export function Divider({ label, inset = 0, testID }: { label?: string; inset?: number; testID?: string }) {
  const { palette } = useTheme();
  if (!label) return <View testID={testID} style={{ height: border.hairline, marginHorizontal: inset, backgroundColor: palette.divider }} />;
  return (
    <View testID={testID} accessibilityRole="text" style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: inset }}>
      <View style={{ flex: 1, height: border.hairline, backgroundColor: palette.divider }} />
      <AText variant="caption" weight="semibold" color={palette.muted}>
        {label}
      </AText>
      <View style={{ flex: 1, height: border.hairline, backgroundColor: palette.divider }} />
    </View>
  );
}

/** A sheet's title (subheading, bold) with an optional back arrow or icon before it and a close cross or `end` after it */
export function SheetHeader({
  title,
  subtitle,
  icon,
  onBack,
  onClose,
  end,
  testID,
}: {
  title: string;
  /** a muted line under the title */
  subtitle?: string;
  /** a quiet icon before the title (the clock of "Remind me") */
  icon?: IconName;
  onBack?: () => void;
  onClose?: () => void;
  end?: ReactNode;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingBottom: 4 }}>
      {onBack ? <BackOrClose kind="back" onPress={onBack} /> : null}
      {icon ? (
        <View style={{ marginEnd: 8 }}>
          <Icon name={icon} size="xl" color={palette.iconNeutral} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <AText variant="subheading" weight="bold" color={palette.header} accessibilityRole="header">
          {title}
        </AText>
        {subtitle ? (
          <AText variant="small" color={palette.muted}>
            {subtitle}
          </AText>
        ) : null}
      </View>
      {end}
      {onClose ? <BackOrClose kind="close" onPress={onClose} /> : null}
    </View>
  );
}

/** The back arrow / close cross of a sheet header */
function BackOrClose({ kind, onPress }: { kind: "back" | "close"; onPress: () => void }) {
  const { t } = useLingui();
  return <IconButton icon={kind === "back" ? "arrow-left" : "x"} label={kind === "back" ? t`Back` : t`Close`} onPress={onPress} testID={kind === "back" ? "sheet-back" : "sheet-close"} />;
}

/** A small title above a group (caption, semibold, muted), an optional icon, and a muted line under it */
export function ListHeading({ title, description, icon, end, testID }: { title: string; description?: string; icon?: IconName; end?: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ gap: 2 }}>
      <View accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 20 }}>
        {icon ? <Icon name={icon} size="sm" color={palette.muted} /> : null}
        <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1, flexGrow: 1 }}>
          {title}
        </AText>
        {end}
      </View>
      {description ? (
        <AText variant="small" color={palette.muted}>
          {description}
        </AText>
      ) : null}
    </View>
  );
}
