/**
 * The one icon-only button of the app: a 44 × 44 tap box (never smaller to
 * the finger) holding one icon, with the kit's press feel (a quick spring,
 * a pressed and hover tint) and a name for screen readers.
 *
 *   <IconButton icon="x" label={t`Close`} onPress={close} />                 // plain: headers, bars, rows
 *   <IconButton icon="pencil-simple" label={t`Edit`} tone="field" onPress={edit} />  // a filled 36 square
 *   <IconButton icon="microphone-slash" label={t`Mute`} tone="overlay" onPress={mute} />
 *
 * tones:
 *   plain    transparent, tinted while pressed (HeaderButton, RowTool)
 *   field    a 36 px filled square inside the 44 box (ToolButton)
 *   tonal    the same on the tonal fill
 *   primary  the same on the accent
 *   overlay  over pictures and video: the dark scrim, a white icon
 *
 * Every hand-drawn 44 px icon Pressable in the app is this.
 */
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { PressScale } from "./Press";

type IconSize = Parameters<typeof Icon>[0]["size"];

export type IconButtonProps = {
  icon: IconName;
  /** what it does, for screen readers (and the long-press tooltip where shown) */
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  tone?: "plain" | "field" | "tonal" | "primary" | "overlay";
  /** the drawn box: 44 (default), a smaller 36 or 28 (on a small picture), a larger 52; the tap box stays 44 */
  box?: 28 | 36 | 44 | 52;
  /** the icon's size (default lg, xl on filled tones) */
  size?: IconSize;
  /** the icon's colour, when it is not the tone's own */
  color?: string;
  danger?: boolean;
  /** a toggle that is on (a panel it opens is open): the selected fill, a bright icon */
  active?: boolean;
  /** a small accent dot at the top end (a filter that is set, something new) */
  dot?: boolean;
  disabled?: boolean;
  testID?: string;
};

export function IconButton({ icon, label, onPress, onLongPress, tone = "plain", box, size, color, danger, active, dot, disabled, testID }: IconButtonProps) {
  const { palette } = useTheme();
  const filled = tone !== "plain";
  const drawn = box ?? (filled && tone !== "overlay" ? 36 : 44);
  // always a rounded square: an icon never sits on a round disc (design rules)
  // a small filled box (28 px over a picture) with the card corner would read as a
  // disc: Maher's rule is no icon in a circle, so it stays a rounded square
  const corner = filled ? (drawn <= 32 ? radius.md - 2 : radius.card) : radius.sm;
  const fill = (pressed: boolean, hovered: boolean) => {
    // over a picture the scrim stays (the icon lights up instead)
    if (active && tone !== "overlay") return palette.navSelected;
    switch (tone) {
      case "field":
        return pressed || hovered ? palette.navSelected : palette.field;
      case "tonal":
        return pressed || hovered ? palette.tonalHover : palette.tonal;
      case "primary":
        return pressed ? palette.accentPressed : hovered ? palette.accentHover : palette.accent;
      case "overlay":
        return pressed ? palette.overlayScrimPressed : palette.overlayScrim;
      default:
        return pressed || hovered ? palette.navHover : "transparent";
    }
  };
  const ink = (hovered: boolean) =>
    color ??
    (danger
      ? palette.danger
      : tone === "primary"
        ? palette.onAccent
        : tone === "overlay"
          ? active
            ? palette.accentText
            : palette.onOverlay
          : filled
            ? palette.fg2
            : active || hovered
              ? palette.iconHover
              : palette.iconMuted);
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, ...(active === undefined ? null : { selected: active }) }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      scale={0.92}
      // the tap box is 44 whatever is drawn (a 52 box is its own tap box)
      style={{ minWidth: Math.max(44, drawn), minHeight: Math.max(44, drawn), alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1 }}
    >
      {({ pressed, hovered }) => (
        <View style={{ width: drawn, height: drawn, borderRadius: corner, alignItems: "center", justifyContent: "center", backgroundColor: fill(pressed, hovered) }}>
          <Icon name={icon} size={size ?? (drawn <= 28 ? "sm" : filled && tone !== "overlay" ? "xl" : "lg")} color={ink(hovered)} />
          {dot ? <View pointerEvents="none" style={{ position: "absolute", top: drawn > 36 ? 9 : 4, end: drawn > 36 ? 9 : 4, width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.accent, borderWidth: 1.5, borderColor: palette.frame }} /> : null}
        </View>
      )}
    </PressScale>
  );
}
