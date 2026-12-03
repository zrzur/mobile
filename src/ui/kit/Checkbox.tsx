/**
 * Ticking things, one look everywhere:
 *
 *   CheckBox   the 20 px square (radius 6, the field fill and a hairline;
 *              the accent fill and a drawn tick when on: web Checkbox)
 *   RadioDot   the 20 px circle of a single choice
 *   Checkbox   a row that ticks: the box, then its words; a list row
 *              (52 px, hairline above unless first) or `compact` inside a
 *              padded panel or a form (44 px, no line)
 *
 * The settings' CheckBox / RadioDot / CheckRow, the chat's Tick and the
 * sign-up and bot consent boxes are these.
 */
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { haptics } from "./haptics";
import { RowDivider } from "./ListRow";

/** `invalid`: a required box left empty (a red edge) */
export function CheckBox({ on, invalid }: { on: boolean; invalid?: boolean }) {
  const { palette } = useTheme();
  return (
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: invalid ? palette.danger : on ? palette.accent : palette.borderStrong,
        backgroundColor: on ? palette.accent : palette.field,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {on ? (
        <Svg width={12} height={12} viewBox="0 0 12 12">
          <Path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke={palette.onAccent} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
}

export function RadioDot({ on }: { on: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: on ? palette.accent : palette.borderStrong, alignItems: "center", justifyContent: "center" }}>
      {on ? <View style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: palette.accent }} /> : null}
    </View>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  children,
  disabled,
  first,
  compact,
  testID,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** its name for screen readers (default: the words, when they are plain text) */
  label?: string;
  children: ReactNode;
  disabled?: boolean;
  first?: boolean;
  /** inside a padded panel or a form: no row padding or line */
  compact?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label ?? (typeof children === "string" ? children : undefined)}
      accessibilityState={{ checked, disabled: !!disabled }}
      aria-checked={checked}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onChange(!checked);
      }}
      style={({ pressed }) => ({
        minHeight: compact ? 44 : 52,
        // compact: the box stays by the first line of a sentence that wraps
        paddingVertical: 12,
        paddingHorizontal: compact ? 0 : 16,
        flexDirection: "row",
        alignItems: compact ? "flex-start" : "center",
        gap: compact ? 10 : 12,
        opacity: disabled ? 0.5 : 1,
        borderRadius: compact ? radius.xs : 0,
        backgroundColor: pressed && !compact ? palette.navSelected : "transparent",
      })}
    >
      {first || compact ? null : <RowDivider />}
      <CheckBox on={checked} />
      <View style={{ flex: 1, gap: 2 }}>{children}</View>
    </Pressable>
  );
}
