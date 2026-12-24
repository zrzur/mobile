/**
 * Choosing one value, the same way everywhere in the app (owner, 2026-12-02:
 * whatever opens, opens as a sheet from the bottom, never as a list that
 * unfolds in the page): a field or a pill shows the value; tapping it opens
 * a bottom sheet with the options, the chosen one ticked.
 *
 *   <Select label={t`Open for`} value={hours} options={[{ value: 24, label: t`24 hours` }]} onChange={setHours} />
 *
 * `PickerSheet`, `SelectField` and `SelectPill` are the parts, for screens
 * that open the sheet themselves.
 */
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { RADIUS } from "@/theme/palette";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { ChromeScale } from "./fontScale";
import { Sheet } from "./Sheet";
import { AText } from "./Text";

/** Options in a bottom sheet (web: select). Rows are the kit settings row: 52 px, 12/16. */
export function PickerSheet<T extends string | number>({
  visible,
  title,
  options,
  value,
  onPick,
  onClose,
  testID,
}: {
  visible: boolean;
  title: string;
  /** `family`: the label drawn in that font (Appearance → Fonts); `hint`: a muted line under it */
  options: { value: T; label: string; family?: string; hint?: string }[];
  value: T;
  onPick: (value: T) => void;
  onClose: () => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} testID={testID}>
      <AText variant="bodyLarge" weight="semibold" color={palette.header} accessibilityRole="header">
        {title}
      </AText>
      {/* the settings row box (app/parts RowGroup), drawn here so the kit needs no screen code */}
      <View style={{ borderRadius: radius.box, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.cardBorder, overflow: "hidden" }}>
        <View accessibilityRole="radiogroup">
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <Pressable
                key={String(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => {
                  onPick(o.value);
                  onClose();
                }}
                style={({ pressed }) => ({
                  minHeight: 52,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: palette.divider,
                  backgroundColor: pressed ? palette.navSelected : "transparent",
                })}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <AText variant="bodyLarge" weight={on ? "semibold" : "medium"} color={on ? palette.accentText : palette.fg} style={o.family ? { fontFamily: o.family } : undefined}>
                    {o.label}
                  </AText>
                  {o.hint ? (
                    <AText variant="caption" color={palette.muted}>
                      {o.hint}
                    </AText>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Sheet>
  );
}

/**
 * A compact select (filters, slow mode, a row's value): a 36 px tonal pill
 * with a hairline and a caret, inside a 44 × 44 tap box (like kit Button sm).
 */
export function SelectPill({
  label,
  value,
  onPress,
  disabled,
  icon,
  testID,
}: {
  /** what is being chosen, for screen readers */
  label: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: IconName;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 44, minWidth: 44, maxWidth: 240, flexShrink: 1, justifyContent: "center", alignSelf: "flex-start", opacity: disabled ? 0.5 : 1 }}
    >
      {({ pressed }) => (
        <ChromeScale>
          <View
            style={{
              minHeight: 36,
              paddingStart: 12,
              paddingEnd: 8,
              borderRadius: RADIUS,
              borderWidth: 1,
              borderColor: palette.tonalBorder,
              backgroundColor: pressed && !disabled ? palette.tonalHover : palette.tonal,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
            }}
          >
            {icon ? <Icon name={icon} size="md" color={palette.fg2} /> : null}
            <AText variant="label" weight="medium" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
              {value}
            </AText>
            <Icon name="caret-down" size="md" color={palette.iconMuted} />
          </View>
        </ChromeScale>
      )}
    </Pressable>
  );
}

/**
 * A form select: the kit text-field box (44 px, radius 10, 12 px padding)
 * with the value and a caret. With no value it shows `placeholder` muted;
 * `invalid` draws the danger edge; `leading` sits before the words (an emoji).
 */
export function SelectField({
  label,
  value,
  onPress,
  placeholder,
  leading,
  invalid,
  autoDir,
  disabled,
  testID,
}: {
  label: string;
  value: string;
  onPress: () => void;
  placeholder?: string;
  leading?: ReactNode;
  invalid?: boolean;
  /** the value is people's words (names): read in their own direction */
  autoDir?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  const empty = !value;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: value || placeholder || "" }}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        // the desktop's field: 14 px frame at 44 px, the input fill
        borderRadius: radius.lg,
        paddingStart: 12,
        paddingEnd: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        opacity: disabled ? 0.5 : 1,
        backgroundColor: palette.input,
        borderWidth: 1,
        borderColor: invalid ? palette.danger : pressed ? palette.fieldBorderHover : palette.fieldBorder,
      })}
    >
      {leading}
      <AText autoDir={autoDir} variant="bodyLargeTight" color={empty ? palette.muted : palette.fg} style={{ flex: 1 }} numberOfLines={1}>
        {empty ? (placeholder ?? "—") : value}
      </AText>
      <Icon name="caret-down" size="md" color={palette.iconMuted} />
    </Pressable>
  );
}

export type SelectOption<T extends string | number> = { value: T; label: string; family?: string; hint?: string };

/**
 * A field that opens its options in a bottom sheet (the app's one select).
 * `pill`: the compact tonal pill instead of the text-field box (filters).
 */
export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
  title,
  pill,
  icon,
  disabled,
  testID,
}: {
  /** what is chosen (screen readers; the sheet's title unless `title`) */
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  title?: string;
  pill?: boolean;
  icon?: IconName;
  disabled?: boolean;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = options.find((o) => o.value === value)?.label ?? String(value);
  return (
    <>
      {pill ? (
        <SelectPill label={label} value={shown} icon={icon} disabled={disabled} onPress={() => setOpen(true)} testID={testID} />
      ) : (
        <SelectField label={label} value={shown} disabled={disabled} onPress={() => setOpen(true)} testID={testID} />
      )}
      <PickerSheet visible={open} title={title ?? label} options={options} value={value} onPick={onChange} onClose={() => setOpen(false)} testID={testID ? `${testID}-sheet` : undefined} />
    </>
  );
}
