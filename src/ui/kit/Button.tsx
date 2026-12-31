import { useLingui } from "@lingui/react/macro";
import { ActivityIndicator, View } from "react-native";

import { hit, radius } from "@/theme/tokens";
import { useTheme } from "@/theme/ThemeProvider";

import { Icon, type IconName } from "../Icon";
import { ChromeScale } from "./fontScale";
import { AText } from "./Text";
import { PressScale } from "./Press";

export type ButtonVariant = "primary" | "tonal" | "outline" | "danger" | "ghost" | "text";
export type ButtonSize = "lg" | "md" | "sm";

/**
 * The one button (web: Button). Every size keeps a 44 × 44 tap box, and is
 * drawn at its own height inside it, as the web does on a phone (owner,
 * 2026-11-17: every button drawn 44 px tall looked oversized):
 * - lg: 44 px, 15/600, 16 px side padding (web "xl" has 22, too wide beside
 *   other buttons in a phone row): sheet and dialog
 *   actions, the sign-in pages
 * - md: 36 px, 15/600, 16 px padding (web "md"): page buttons, the save bar
 * - sm: 32 px, 14/600, 12 px padding (web "sm"): row controls such as
 *   "Change" or "Edit"
 * Variants: primary = accent fill, tonal = raised slate with a hairline,
 * outline = a strong hairline and no fill (web "outlined"), danger =
 * destructive fill, ghost = no fill (pressed tint only), text = no fill
 * and accent words (web "text": "Edit", "Show more"). `danger` turns the
 * words red on the unfilled ones (outline, ghost, text: "Remove").
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "lg",
  icon,
  status = "ready",
  disabled,
  fill,
  grow,
  danger,
  testID,
  accessibilityLabel,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  /** submitting shows a spinner and ignores taps; success shows a check */
  status?: "ready" | "submitting" | "success";
  disabled?: boolean;
  /** stretch to the width of the parent */
  fill?: boolean;
  /** share a row with its neighbours, one width each (a sheet's Cancel / Save) */
  grow?: boolean;
  /** red words on an unfilled button (outline, ghost, text) */
  danger?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const busy = status !== "ready";
  const sm = size === "sm";
  const drawn = size === "sm" ? hit.controlSm : size === "md" ? hit.controlMd : hit.control;
  const padding = variant === "text" ? (size === "sm" ? 8 : 12) : size === "sm" ? 12 : 16;
  const unfilled = variant === "outline" || variant === "ghost" || variant === "text";
  const ink =
    variant === "primary" || variant === "danger"
      ? palette.onAccent
      : danger && unfilled
        ? palette.danger
        : variant === "ghost"
          ? palette.fg2
          : variant === "text"
            ? palette.accentText
            : palette.fg;
  const background = (pressed: boolean) => {
    const down = pressed && !busy && !disabled;
    switch (variant) {
      case "primary":
        return down ? palette.accentPressed : palette.accent;
      case "danger":
        return down ? palette.dangerFillPressed : palette.dangerFill;
      case "tonal":
        return down ? palette.borderStrong : palette.tonal;
      case "outline":
      case "ghost":
      case "text":
        return down ? palette.navHover : "transparent";
    }
  };
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      scale={busy || disabled ? 1 : 0.96}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, busy: status === "submitting" }}
      accessibilityHint={status === "submitting" ? t`Please wait…` : undefined}
      disabled={disabled}
      onPress={busy ? undefined : onPress}
      style={{
        minHeight: hit.min,
        minWidth: hit.min,
        justifyContent: "center",
        alignSelf: fill ? "stretch" : "auto",
        ...(grow ? { flex: 1, minWidth: 0 } : null),
      }}
    >
      {({ pressed }) => (
        <ChromeScale>
          <View
            style={{
              minHeight: drawn,
              paddingHorizontal: padding,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: variant === "tonal" ? palette.tonalBorder : variant === "outline" ? palette.outlineBorder : "transparent",
              backgroundColor: background(pressed),
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              // here, not on PressScale: its press animation sets the outer opacity (1) over any given there
              opacity: disabled ? 0.5 : 1,
            }}
          >
            {status === "submitting" ? (
              <ActivityIndicator size={16} color={ink} accessibilityElementsHidden />
            ) : status === "success" ? (
              <Icon name="check-circle" size="menu" color={ink} />
            ) : icon ? (
              <Icon name={icon} size={sm ? 16 : 18} color={ink} />
            ) : null}
            <AText variant={sm ? "label" : "bodyTight"} weight="semibold" color={ink} numberOfLines={1} style={{ flexShrink: 1 }}>
              {label}
            </AText>
          </View>
        </ChromeScale>
      )}
    </PressScale>
  );
}
